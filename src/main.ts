import { Notice, Plugin } from "obsidian";
import * as path from "path";
import { BackupService } from "./backup/backup-service";
import { filterSnapshotForNotice, withObsidianIgnored } from "./close/close-change-detector";
import { CloseGuard } from "./close/close-guard";
import { DiffEngine } from "./diff/diff-engine";
import type { SyncDiff } from "./diff/diff-types";
import { createTranslator, type Translate } from "./i18n";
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
import { SyncActionModal } from "./ui/sync-action-modal";
import { SafeSyncStatusBar } from "./ui/status-bar";
import { SafeSyncError } from "./utils/errors";
import { isWindows } from "./utils/platform";
import { validateSyncPaths } from "./utils/paths";
import { nowIso } from "./utils/time";

interface PreparedSyncPlan {
  state: SyncState;
  diff?: SyncDiff;
  plan: SyncPlan;
}

export default class SafeManualSyncPlugin extends Plugin {
  settings: SafeManualSyncSettings = DEFAULT_SETTINGS;
  readonly t: Translate = createTranslator();
  private readonly logger = new Logger();
  private readonly diffEngine = new DiffEngine();
  private readonly planner = new SyncPlanner();
  private stateStore!: StateStore;
  private snapshotService!: SnapshotService;
  private robocopy!: RobocopyExecutor;
  private backup!: BackupService;
  private lock!: LockService;
  private closeGuard!: CloseGuard;
  private cachedState?: SyncState;
  private statusBar?: SafeSyncStatusBar;

  async onload(): Promise<void> {
    this.stateStore = new StateStore(this);
    this.settings = await this.stateStore.loadSettings(DEFAULT_SETTINGS);
    if (!this.settings.localPath.trim()) this.settings.localPath = this.getCurrentVaultPath();
    if (!this.settings.backupPath.trim()) this.settings.backupPath = DEFAULT_SETTINGS.backupPath;
    this.settings.excludedFiles = mergeUnique(this.settings.excludedFiles, DEFAULT_SETTINGS.excludedFiles);
    this.settings.excludedFolders = mergeUnique(this.settings.excludedFolders, DEFAULT_SETTINGS.excludedFolders);
    this.cachedState = await this.stateStore.loadState(this.settings);
    this.snapshotService = new SnapshotService(this.logger);
    this.robocopy = new RobocopyExecutor(this.logger);
    this.backup = new BackupService(this.logger);
    this.lock = new LockService(this.getLockPath());
    this.closeGuard = new CloseGuard(this.app, () => ({ settings: this.settings, state: this.cachedState }), this.logger, this.t);
    this.closeGuard.start();
    this.addSettingTab(new SafeManualSyncSettingTab(this.app, this, this.t));
    this.statusBar = new SafeSyncStatusBar(this.addStatusBarItem(), this.logger);
    this.statusBar.setText(isWindows() ? this.t("statusReady") : this.t("statusWindowsOnly"));

    this.addRibbonIcon("refresh-cw", this.t("ribbonAction"), () => void this.handleRibbonAction());
    this.addCommand({ id: "safe-sync-download", name: this.t("commandDownload"), callback: () => void this.runSync("download") });
    this.addCommand({ id: "safe-sync-upload", name: this.t("commandUpload"), callback: () => void this.runSync("upload") });
    this.addCommand({ id: "safe-sync-analyze", name: this.t("commandAnalyze"), callback: () => void this.analyzeStatus() });
    this.addCommand({ id: "safe-sync-initialize-baseline", name: this.t("commandInitializeBaseline"), callback: () => void this.initializeBaseline() });
    this.addCommand({ id: "safe-sync-show-logs", name: this.t("commandShowLogs"), callback: () => new LogModal(this.app, this.logger, this.t).open() });
    this.logger.info(this.t("pluginLoaded"));
    window.setTimeout(() => void this.showStartupCloudChangesNotice(), 1000);
  }

  onunload(): void {
    this.closeGuard?.stop();
    this.logger.info(this.t("pluginUnloaded"));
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
        new Notice(this.t("noBaseline"));
        this.logger.warn(this.t("analysisBlockedNoBaseline"));
        return;
      }
      const baseline = filterSnapshotForNotice(state.baseline, this.settings);
      const diff = this.diffEngine.compareBoth(baseline, local, cloud, this.settings.mtimeToleranceMs);
      this.logger.info(this.t("analysisResult"), summarizeDiff(diff));
      new Notice(this.t("statusChanges", { local: countChanges(diff.local), cloud: countChanges(diff.cloud) }));
    } catch (error) {
      this.handleError(this.t("analyzeFailed"), error);
    }
  }

  private async initializeBaseline(): Promise<boolean> {
    try {
      this.assertWindows();
      await this.validatePathsOrThrow();
      const { local, cloud } = await this.scanBoth();
      if (!this.diffEngine.areEquivalent(local, cloud, this.settings.mtimeToleranceMs)) {
        const localVsCloud = this.diffEngine.compareSnapshot(local, cloud, this.settings.mtimeToleranceMs);
        const cloudVsLocal = this.diffEngine.compareSnapshot(cloud, local, this.settings.mtimeToleranceMs);
        const summary = this.formatDiffSummary(localVsCloud, cloudVsLocal);
        this.logger.warn(this.t("baselineInitBlockedLog"), { summary, localVsCloud, cloudVsLocal });
        new Notice(this.t("baselineInitBlockedNotice"));
        return false;
      }
      const state: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: local,
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: "initial",
        lastRunSummary: this.t("baselineInitialSummary")
      };
      await this.stateStore.saveState(state);
      this.cachedState = state;
      this.logger.info(this.t("baselineSavedLog"));
      new Notice(this.t("baselineSavedNotice"));
      return true;
    } catch (error) {
      this.handleError(this.t("baselineInitFailed"), error);
      return false;
    }
  }

  private async handleRibbonAction(): Promise<void> {
    try {
      this.assertWindows();
      await this.validatePathsOrThrow();
      const state = await this.stateStore.loadState(this.settings);
      if (!state.baseline) {
        new Notice(this.t("baselineMissingRibbon"));
        const initialized = await this.initializeBaseline();
        if (!initialized) return;
      }

      const prepared = await this.preparePlan("upload");
      if (!prepared.diff) {
        this.showSyncActionModal();
        return;
      }
      this.logger.info(this.t("analysisResult"), summarizeDiff(prepared.diff));

      if (!prepared.diff.local.hasChanges && !prepared.diff.cloud.hasChanges) {
        new Notice(this.t("noChanges"));
        return;
      }
      if (prepared.diff.local.hasChanges && !prepared.diff.cloud.hasChanges) {
        new Notice(this.t("ribbonAutoUpload"));
        await this.confirmAndExecutePreparedPlan(prepared);
        return;
      }
      if (prepared.diff.cloud.hasChanges && !prepared.diff.local.hasChanges) {
        new Notice(this.t("ribbonAutoDownload"));
        await this.confirmAndExecutePreparedPlan(await this.preparePlan("download"));
        return;
      }

      this.logger.warn(this.t("plannerBothChanged"), summarizeDiff(prepared.diff));
      new Notice(this.t("ribbonBothChanged"));
    } catch (error) {
      this.handleError(this.t("syncFailed"), error);
    }
  }

  private showSyncActionModal(): void {
    new SyncActionModal(this.app, this.t, (direction) => void this.runSync(direction)).open();
  }

  private async showStartupCloudChangesNotice(): Promise<void> {
    try {
      if (!isWindows() || !this.settings.localPath.trim() || !this.settings.cloudPath.trim()) return;
      const state = await this.stateStore.loadState(this.settings);
      this.cachedState = state;
      if (!state.baseline) return;
      const pathValidation = await validateSyncPaths(this.settings.localPath, this.settings.cloudPath);
      if (!pathValidation.ok) return;

      const { local, cloud } = await this.scanBothForStartupNotice();
      const baseline = filterSnapshotForNotice(state.baseline, withObsidianIgnored(this.settings));
      const diff = this.diffEngine.compareBoth(baseline, local, cloud, this.settings.mtimeToleranceMs);
      if (!diff.cloud.hasChanges) return;

      const message = diff.local.hasChanges ? this.t("startupBothChangesNotice") : this.t("startupCloudChangesNotice");
      this.logger.warn(this.t("startupCloudChangesLog"), summarizeDiff(diff));
      this.showPersistentNotice(message);
    } catch (error) {
      this.logger.warn("No se pudo comprobar cambios de iCloud al iniciar.", error);
    }
  }

  private showPersistentNotice(message: string): void {
    const fragment = document.createDocumentFragment();
    const container = fragment.createDiv({ cls: "safe-manual-sync-startup-notice" });
    container.createSpan({ text: message });
    const closeButton = container.createEl("button", { cls: "safe-manual-sync-startup-notice-close", text: "×", attr: { "aria-label": this.t("close") } });
    const notice = new Notice(fragment, 0);
    closeButton.addEventListener("click", () => notice.hide());
  }

  private async runSync(direction: SyncDirection): Promise<void> {
    let lockAcquired = false;
    try {
      this.assertWindows();
      await this.validatePathsOrThrow();
      const existingLock = await this.lock.getActiveLock();
      if (existingLock) throw new SafeSyncError(this.t("activeLock", { startedAt: existingLock.startedAt }));

      const prepared = await this.preparePlan(direction);
      const accepted = await this.confirmPreparedPlan(prepared.plan);
      if (!accepted) return;

      await this.lock.acquire(direction);
      lockAcquired = true;
      if (prepared.plan.destructive && this.settings.backupBeforeDestructiveSync) {
        if (!this.settings.backupPath.trim()) throw new SafeSyncError(this.t("missingBackupPath"));
        await this.backup.backupDestructiveTargets(prepared.plan, this.settings.backupPath);
      }

      const result = await this.robocopy.run(prepared.plan.sourcePath, prepared.plan.targetPath, this.settings.robocopyFlags, this.getRobocopyOptions());
      this.logger.info(this.describeRobocopyExitCode(result.exitCode), result);
      if (!isRobocopySuccess(result.exitCode)) {
        await this.stateStore.saveState({ ...prepared.state, lastKnownRobocopyExitCode: result.exitCode ?? undefined, lastRunSummary: this.describeRobocopyExitCode(result.exitCode) });
        throw new SafeSyncError(this.t("robocopyFailed"));
      }

      const rescanned = await this.scanBoth();
      if (!this.diffEngine.areEquivalent(rescanned.local, rescanned.cloud, this.settings.mtimeToleranceMs)) {
        throw new SafeSyncError(this.t("suspiciousRescan"));
      }
      const newState: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: direction === "upload" ? rescanned.local : rescanned.cloud,
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: direction,
        lastKnownRobocopyExitCode: result.exitCode ?? undefined,
        lastRunSummary: this.t("syncCompletedSummary", { direction, detail: this.describeRobocopyExitCode(result.exitCode) })
      };
      await this.stateStore.saveState(newState);
      this.cachedState = newState;
      this.logger.info(this.t("baselineUpdatedAfterRobocopy"));
      new Notice(this.t("syncCompletedNotice"));
    } catch (error) {
      this.handleError(this.t("syncFailed"), error);
    } finally {
      if (lockAcquired) await this.lock.release();
    }
  }

  private async scanBoth(): Promise<{ local: Snapshot; cloud: Snapshot }> {
    this.logger.info(this.t("scanStarted"), { localPath: this.settings.localPath, cloudPath: this.settings.cloudPath });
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

  private async scanBothForStartupNotice(): Promise<{ local: Snapshot; cloud: Snapshot }> {
    const noticeSettings = withObsidianIgnored(this.settings);
    this.logger.info(this.t("scanStarted"), { localPath: this.settings.localPath, cloudPath: this.settings.cloudPath, ignoredForNotice: ".obsidian" });
    const options = {
      strictHash: noticeSettings.strictHash,
      excludedFiles: noticeSettings.excludedFiles,
      excludedFolders: noticeSettings.excludedFolders,
      backupPath: noticeSettings.backupPath
    };
    const local = await this.snapshotService.scan(noticeSettings.localPath, options);
    const cloud = await this.snapshotService.scan(noticeSettings.cloudPath, options);
    return { local, cloud };
  }

  private assertWindows(): void {
    if (!isWindows()) throw new SafeSyncError(this.t("windowsOnlyMessage"));
  }

  private async validatePathsOrThrow(): Promise<void> {
    if (!this.settings.localPath.trim() || !this.settings.cloudPath.trim()) {
      throw new SafeSyncError(this.t("missingRequiredPaths"));
    }
    const result = await validateSyncPaths(this.settings.localPath, this.settings.cloudPath);
    for (const warning of result.warnings) this.logger.warn(warning);
    if (!result.ok) throw new SafeSyncError(result.errors.join("\n"));
  }

  private showPlan(plan: SyncPlan): Promise<boolean> {
    return new Promise((resolve) => new PlanModal(this.app, plan, this.t, resolve).open());
  }

  private async preparePlan(direction: SyncDirection): Promise<PreparedSyncPlan> {
    const state = await this.stateStore.loadState(this.settings);
    this.cachedState = state;
    const { local, cloud } = await this.scanBoth();
    const baseline = state.baseline ? filterSnapshotForNotice(state.baseline, this.settings) : undefined;
    const diff = baseline ? this.diffEngine.compareBoth(baseline, local, cloud, this.settings.mtimeToleranceMs) : undefined;
    const plan = this.planner.createPlan({
      direction,
      diff,
      hasBaseline: Boolean(state.baseline),
      localPath: this.settings.localPath,
      cloudPath: this.settings.cloudPath,
      messages: this.getPlannerMessages()
    });
    this.logger.info(this.t("planGenerated"), { decision: plan.decision, reasons: plan.reasons, destructive: plan.destructive, diff: diff ? summarizeDiff(diff) : this.t("noBaselineShort") });
    return { state, diff, plan };
  }

  private async confirmAndExecutePreparedPlan(prepared: PreparedSyncPlan): Promise<void> {
    let lockAcquired = false;
    try {
      const existingLock = await this.lock.getActiveLock();
      if (existingLock) throw new SafeSyncError(this.t("activeLock", { startedAt: existingLock.startedAt }));

      const accepted = await this.confirmPreparedPlan(prepared.plan);
      if (!accepted) return;

      await this.lock.acquire(prepared.plan.direction);
      lockAcquired = true;
      if (prepared.plan.destructive && this.settings.backupBeforeDestructiveSync) {
        if (!this.settings.backupPath.trim()) throw new SafeSyncError(this.t("missingBackupPath"));
        await this.backup.backupDestructiveTargets(prepared.plan, this.settings.backupPath);
      }

      const result = await this.robocopy.run(prepared.plan.sourcePath, prepared.plan.targetPath, this.settings.robocopyFlags, this.getRobocopyOptions());
      this.logger.info(this.describeRobocopyExitCode(result.exitCode), result);
      if (!isRobocopySuccess(result.exitCode)) {
        await this.stateStore.saveState({ ...prepared.state, lastKnownRobocopyExitCode: result.exitCode ?? undefined, lastRunSummary: this.describeRobocopyExitCode(result.exitCode) });
        throw new SafeSyncError(this.t("robocopyFailed"));
      }

      const rescanned = await this.scanBoth();
      if (!this.diffEngine.areEquivalent(rescanned.local, rescanned.cloud, this.settings.mtimeToleranceMs)) {
        throw new SafeSyncError(this.t("suspiciousRescan"));
      }
      const newState: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: prepared.plan.direction === "upload" ? rescanned.local : rescanned.cloud,
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: prepared.plan.direction,
        lastKnownRobocopyExitCode: result.exitCode ?? undefined,
        lastRunSummary: this.t("syncCompletedSummary", { direction: prepared.plan.direction, detail: this.describeRobocopyExitCode(result.exitCode) })
      };
      await this.stateStore.saveState(newState);
      this.cachedState = newState;
      this.logger.info(this.t("baselineUpdatedAfterRobocopy"));
      new Notice(this.t("syncCompletedNotice"));
    } finally {
      if (lockAcquired) await this.lock.release();
    }
  }

  private async confirmPreparedPlan(plan: SyncPlan): Promise<boolean> {
    const accepted = await this.showPlan(plan);
    if (!accepted || plan.decision !== "allowed") {
      new Notice(plan.decision === "noop" ? this.t("noChanges") : this.t("syncNotExecuted"));
      return false;
    }
    if (plan.requiresStrongConfirmation && !(await this.showStrongConfirmation(plan))) {
      this.logger.warn(this.t("destructiveConfirmationCancelledLog"));
      new Notice(this.t("destructiveConfirmationCancelledNotice"));
      return false;
    }
    return true;
  }

  private showStrongConfirmation(plan: SyncPlan): Promise<boolean> {
    return new Promise((resolve) => new StrongConfirmModal(this.app, plan, this.t, resolve).open());
  }

  private handleError(message: string, error: unknown): void {
    this.logger.error(message, error);
    const detail = error instanceof Error ? error.message : String(error);
    new Notice(`${message} ${detail}`);
  }

  private describeRobocopyExitCode(exitCode: number | null): string {
    return describeRobocopyExitCode(exitCode, {
      nullExit: this.t("robocopyNullExit"),
      successExit: (code) => this.t("robocopySuccessExit", { exitCode: code }),
      errorExit: (code) => this.t("robocopyErrorExit", { exitCode: code })
    });
  }

  private getPlannerMessages(): {
    noBaseline: string;
    bothChanged: string;
    cloudChangedUpload: string;
    localChangedDownload: string;
    conflictFiles: string;
  } {
    return {
      noBaseline: this.t("plannerNoBaseline"),
      bothChanged: this.t("plannerBothChanged"),
      cloudChangedUpload: this.t("plannerCloudChangedUpload"),
      localChangedDownload: this.t("plannerLocalChangedDownload"),
      conflictFiles: this.t("plannerConflictFiles")
    };
  }

  private getRobocopyOptions(): { excludedFiles: string[]; excludedFolders: string[] } {
    return {
      excludedFiles: this.settings.excludedFiles,
      excludedFolders: this.settings.excludedFolders
    };
  }

  private formatDiffSummary(
    localVsCloud: { added: string[]; modified: string[]; deleted: string[] },
    cloudVsLocal: { added: string[]; modified: string[]; deleted: string[] }
  ): string {
    return this.t("diffSummary", {
      localAdded: localVsCloud.added.length,
      localModified: localVsCloud.modified.length,
      localDeleted: localVsCloud.deleted.length,
      cloudAdded: cloudVsLocal.added.length,
      cloudModified: cloudVsLocal.modified.length,
      cloudDeleted: cloudVsLocal.deleted.length
    });
  }

  private getLockPath(): string {
    const basePath = this.getCurrentVaultPath() || this.settings.localPath;
    return path.join(basePath, ".obsidian", "plugins", "safe-manual-sync", "sync.lock");
  }

  private getCurrentVaultPath(): string {
    const adapter = this.app.vault.adapter as unknown as { getBasePath?: () => string };
    return adapter.getBasePath?.() ?? "";
  }
}

function countChanges(changes: { added: string[]; modified: string[]; deleted: string[] }): number {
  return changes.added.length + changes.modified.length + changes.deleted.length;
}

function summarizeDiff(diff: { local: unknown; cloud: unknown }): unknown {
  return diff;
}

function mergeUnique(left: string[], right: string[]): string[] {
  return Array.from(new Set([...left, ...right]));
}
