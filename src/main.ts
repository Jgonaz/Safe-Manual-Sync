import { Notice, Plugin } from "obsidian";
import * as path from "path";
import { BackupService } from "./backup/backup-service";
import { DiffEngine } from "./diff/diff-engine";
import { LockService } from "./lock/lock-service";
import { Logger } from "./logging/logger";
import { LogModal } from "./logging/log-view";
import { SyncPlanner } from "./planner/sync-planner";
import type { SyncDirection, SyncPlan } from "./planner/sync-plan-types";
import { RobocopyExecutor } from "./robocopy/robocopy-executor";
import { describeRobocopyExitCode, isRobocopySuccess } from "./robocopy/robocopy-exit-codes";
import { DEFAULT_SETTINGS, type SafeManualSyncSettings } from "./settings/settings";
import { SafeManualSyncSettingTab } from "./settings/settings-tab";
import { SnapshotService } from "./snapshot/snapshot-service";
import type { Snapshot } from "./snapshot/snapshot-types";
import { CURRENT_STATE_VERSION, type SyncState } from "./state/sync-state";
import { StateStore } from "./state/state-store";
import { StrongConfirmModal } from "./ui/confirm-modal";
import { PlanModal } from "./ui/plan-modal";
import { SafeSyncStatusBar } from "./ui/status-bar";
import { SafeSyncError } from "./utils/errors";
import { isWindows, WINDOWS_ONLY_MESSAGE } from "./utils/platform";
import { validateSyncPaths } from "./utils/paths";
import { nowIso } from "./utils/time";

export default class SafeManualSyncPlugin extends Plugin {
  settings: SafeManualSyncSettings = DEFAULT_SETTINGS;
  private readonly logger = new Logger();
  private readonly diffEngine = new DiffEngine();
  private readonly planner = new SyncPlanner();
  private stateStore!: StateStore;
  private snapshotService!: SnapshotService;
  private robocopy!: RobocopyExecutor;
  private backup!: BackupService;
  private lock!: LockService;
  private statusBar?: SafeSyncStatusBar;

  async onload(): Promise<void> {
    this.stateStore = new StateStore(this);
    this.settings = await this.stateStore.loadSettings(DEFAULT_SETTINGS);
    this.snapshotService = new SnapshotService(this.logger);
    this.robocopy = new RobocopyExecutor(this.logger);
    this.backup = new BackupService(this.logger);
    this.lock = new LockService(this.getLockPath());
    this.addSettingTab(new SafeManualSyncSettingTab(this.app, this));
    this.statusBar = new SafeSyncStatusBar(this.addStatusBarItem(), this.logger);
    this.statusBar.setText(isWindows() ? "listo" : "solo Windows");

    this.addRibbonIcon("refresh-cw", "Safe Sync: Analizar estado", () => void this.analyzeStatus());
    this.addCommand({ id: "safe-sync-upload", name: "Safe Sync: Subir a iCloud", callback: () => void this.runSync("upload") });
    this.addCommand({ id: "safe-sync-download", name: "Safe Sync: Bajar desde iCloud", callback: () => void this.runSync("download") });
    this.addCommand({ id: "safe-sync-analyze", name: "Safe Sync: Analizar estado", callback: () => void this.analyzeStatus() });
    this.addCommand({ id: "safe-sync-initialize-baseline", name: "Safe Sync: Inicializar baseline", callback: () => void this.initializeBaseline() });
    this.addCommand({ id: "safe-sync-show-logs", name: "Safe Sync: Mostrar logs", callback: () => new LogModal(this.app, this.logger).open() });
    this.logger.info("Plugin cargado.");
  }

  onunload(): void {
    this.logger.info("Plugin descargado.");
  }

  async saveSettings(): Promise<void> {
    await this.stateStore.saveSettings(this.settings);
  }

  private async analyzeStatus(): Promise<void> {
    try {
      this.assertWindows();
      await this.validatePathsOrThrow();
      const state = await this.stateStore.loadState(this.settings);
      const { local, cloud } = await this.scanBoth();
      if (!state.baseline) {
        new Notice("No hay baseline. Inicializa baseline si ambas carpetas son equivalentes.");
        this.logger.warn("Análisis bloqueado para sync normal: no hay baseline.");
        return;
      }
      const diff = this.diffEngine.compareBoth(state.baseline, local, cloud, this.settings.mtimeToleranceMs);
      this.logger.info("Resultado de análisis", summarizeDiff(diff));
      new Notice(`Local cambios: ${countChanges(diff.local)} | iCloud cambios: ${countChanges(diff.cloud)}`);
    } catch (error) {
      this.handleError("No se pudo analizar estado.", error);
    }
  }

  private async initializeBaseline(): Promise<void> {
    try {
      this.assertWindows();
      await this.validatePathsOrThrow();
      const { local, cloud } = await this.scanBoth();
      if (!this.diffEngine.areEquivalent(local, cloud, this.settings.mtimeToleranceMs)) {
        const localVsCloud = this.diffEngine.compareSnapshot(local, cloud, this.settings.mtimeToleranceMs);
        const cloudVsLocal = this.diffEngine.compareSnapshot(cloud, local, this.settings.mtimeToleranceMs);
        this.logger.warn("Inicialización de baseline bloqueada: las carpetas no son equivalentes.", { localVsCloud, cloudVsLocal });
        new Notice("Baseline no inicializado: local e iCloud no son equivalentes. Revisa logs.");
        return;
      }
      const state: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: local,
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: "initial",
        lastRunSummary: "Baseline inicial creado con carpetas equivalentes."
      };
      await this.stateStore.saveState(state);
      this.logger.info("Baseline inicial guardado.");
      new Notice("Baseline inicializado correctamente.");
    } catch (error) {
      this.handleError("No se pudo inicializar baseline.", error);
    }
  }

  private async runSync(direction: SyncDirection): Promise<void> {
    let lockAcquired = false;
    try {
      this.assertWindows();
      await this.validatePathsOrThrow();
      const existingLock = await this.lock.getActiveLock();
      if (existingLock) throw new SafeSyncError(`Hay un lock activo desde ${existingLock.startedAt}. No se sincroniza.`);

      const state = await this.stateStore.loadState(this.settings);
      const { local, cloud } = await this.scanBoth();
      const diff = state.baseline ? this.diffEngine.compareBoth(state.baseline, local, cloud, this.settings.mtimeToleranceMs) : undefined;
      const plan = this.planner.createPlan({
        direction,
        diff,
        hasBaseline: Boolean(state.baseline),
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath
      });
      this.logger.info("Plan generado", { decision: plan.decision, reasons: plan.reasons, destructive: plan.destructive, diff: diff ? summarizeDiff(diff) : "sin baseline" });
      const accepted = await this.showPlan(plan);
      if (!accepted || plan.decision !== "allowed") {
        new Notice(plan.decision === "noop" ? "No hay cambios que sincronizar." : "Sincronización no ejecutada.");
        return;
      }
      if (plan.requiresStrongConfirmation && !(await this.showStrongConfirmation(plan))) {
        this.logger.warn("Confirmación destructiva cancelada o incorrecta.");
        new Notice("Confirmación destructiva cancelada. No se ejecutó robocopy.");
        return;
      }

      await this.lock.acquire(direction);
      lockAcquired = true;
      if (plan.destructive && this.settings.backupBeforeDestructiveSync) {
        await this.backup.backupDestination(plan.targetPath, this.settings.backupPath, direction);
      }

      const result = await this.robocopy.run(plan.sourcePath, plan.targetPath, this.settings.robocopyFlags);
      this.logger.info(describeRobocopyExitCode(result.exitCode), result);
      if (!isRobocopySuccess(result.exitCode)) {
        await this.stateStore.saveState({ ...state, lastKnownRobocopyExitCode: result.exitCode ?? undefined, lastRunSummary: describeRobocopyExitCode(result.exitCode) });
        throw new SafeSyncError("robocopy falló. Baseline no actualizado.");
      }

      const rescanned = await this.scanBoth();
      if (!this.diffEngine.areEquivalent(rescanned.local, rescanned.cloud, this.settings.mtimeToleranceMs)) {
        throw new SafeSyncError("robocopy terminó con éxito, pero el reescaneo no considera equivalentes ambas carpetas. Baseline no actualizado.");
      }
      const newState: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: direction === "upload" ? rescanned.local : rescanned.cloud,
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: direction,
        lastKnownRobocopyExitCode: result.exitCode ?? undefined,
        lastRunSummary: `${direction} completado. ${describeRobocopyExitCode(result.exitCode)}`
      };
      await this.stateStore.saveState(newState);
      this.logger.info("Baseline actualizado tras robocopy exitoso.");
      new Notice("Sincronización completada y baseline actualizado.");
    } catch (error) {
      this.handleError("Sincronización bloqueada o fallida.", error);
    } finally {
      if (lockAcquired) await this.lock.release();
    }
  }

  private async scanBoth(): Promise<{ local: Snapshot; cloud: Snapshot }> {
    this.logger.info("Iniciando escaneo de snapshots.", { localPath: this.settings.localPath, cloudPath: this.settings.cloudPath });
    const options = {
      strictHash: this.settings.strictHash,
      excludedFiles: this.settings.excludedFiles,
      excludedFolders: this.settings.excludedFolders,
      backupPath: this.settings.backupPath
    };
    const local = await this.snapshotService.scan(this.settings.localPath, options);
    const cloud = await this.snapshotService.scan(this.settings.cloudPath, options);
    return { local, cloud };
  }

  private assertWindows(): void {
    if (!isWindows()) throw new SafeSyncError(WINDOWS_ONLY_MESSAGE);
  }

  private async validatePathsOrThrow(): Promise<void> {
    const result = await validateSyncPaths(this.settings.localPath, this.settings.cloudPath, this.logger);
    for (const warning of result.warnings) this.logger.warn(warning);
    if (!result.ok) throw new SafeSyncError(result.errors.join("\n"));
  }

  private showPlan(plan: SyncPlan): Promise<boolean> {
    return new Promise((resolve) => new PlanModal(this.app, plan, resolve).open());
  }

  private showStrongConfirmation(plan: SyncPlan): Promise<boolean> {
    return new Promise((resolve) => new StrongConfirmModal(this.app, plan, resolve).open());
  }

  private handleError(message: string, error: unknown): void {
    this.logger.error(message, error);
    const detail = error instanceof Error ? error.message : String(error);
    new Notice(`${message} ${detail}`);
  }

  private getLockPath(): string {
    const adapter = this.app.vault.adapter as unknown as { getBasePath?: () => string };
    const basePath = adapter.getBasePath?.() ?? this.settings.localPath;
    return path.join(basePath, ".obsidian", "plugins", "safe-manual-sync", "sync.lock");
  }
}

function countChanges(changes: { added: string[]; modified: string[]; deleted: string[] }): number {
  return changes.added.length + changes.modified.length + changes.deleted.length;
}

function summarizeDiff(diff: { local: unknown; cloud: unknown }): unknown {
  return diff;
}
