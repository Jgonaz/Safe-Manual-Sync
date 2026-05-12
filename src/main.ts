import { Notice, Plugin } from "obsidian";
import { promises as fs } from "fs";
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
import { ReconcileExecutor } from "./reconcile/reconcile-executor";
import type { ReconcileCopyJob, ReconcilePlan } from "./reconcile/reconcile-plan-types";
import { ReconcilePlanner } from "./reconcile/reconcile-planner";
import { RobocopyExecutor } from "./robocopy/robocopy-executor";
import { describeRobocopyExitCode, isRobocopySuccess } from "./robocopy/robocopy-exit-codes";
import { DEFAULT_SETTINGS, type SafeManualSyncSettings } from "./settings/settings";
import { SafeManualSyncSettingTab } from "./settings/settings-tab";
import { SnapshotService } from "./snapshot/snapshot-service";
import type { Snapshot } from "./snapshot/snapshot-types";
import { CURRENT_STATE_VERSION, type SyncState } from "./state/sync-state";
import { StateStore } from "./state/state-store";
import { StrongConfirmModal } from "./ui/confirm-modal";
import { PlanModal, type PlanModalResult } from "./ui/plan-modal";
import { ReconcileModal } from "./ui/reconcile-modal";
import { SyncActionModal } from "./ui/sync-action-modal";
import { SafeSyncStatusBar } from "./ui/status-bar";
import { SafeSyncError } from "./utils/errors";
import { isWindows } from "./utils/platform";
import { normalizeRelativePath, validateSyncPaths } from "./utils/paths";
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
  private readonly reconcilePlanner = new ReconcilePlanner();
  private stateStore!: StateStore;
  private snapshotService!: SnapshotService;
  private robocopy!: RobocopyExecutor;
  private reconcileExecutor!: ReconcileExecutor;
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
    this.settings.excludedFiles = removeItems(this.settings.excludedFiles, DEFAULT_SETTINGS.ignoreMtimeForFiles);
    this.settings.excludedFolders = mergeUnique(this.settings.excludedFolders, DEFAULT_SETTINGS.excludedFolders);
    this.settings.ignoreMtimeForFiles = mergeUnique(this.settings.ignoreMtimeForFiles, DEFAULT_SETTINGS.ignoreMtimeForFiles);
    this.cachedState = await this.stateStore.loadState(this.settings);
    this.snapshotService = new SnapshotService(this.logger);
    this.robocopy = new RobocopyExecutor(this.logger);
    this.reconcileExecutor = new ReconcileExecutor(this.logger);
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
    this.addCommand({ id: "safe-sync-create-manual-backup", name: this.t("commandCreateManualBackup"), callback: () => void this.createManualBackup() });
    this.addCommand({ id: "safe-sync-reconcile", name: this.t("commandReconcile"), callback: () => void this.runReconcile() });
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

  async createManualBackup(): Promise<void> {
    let lockAcquired = false;
    try {
      this.assertWindows();
      if (!this.settings.localPath.trim()) throw new SafeSyncError(this.t("missingLocalPathForBackup"));
      if (!this.settings.backupPath.trim()) throw new SafeSyncError(this.t("missingBackupPath"));
      const existingLock = await this.lock.getActiveLock();
      if (existingLock) throw new SafeSyncError(this.t("activeLock", { startedAt: existingLock.startedAt }));

      await this.lock.acquire("manual-backup");
      lockAcquired = true;
      const backupPath = await this.backup.backupManualVault(this.settings.localPath, this.settings.backupPath);
      new Notice(this.t("manualBackupCompletedNotice", { path: backupPath }));
    } catch (error) {
      this.handleError(this.t("manualBackupFailed"), error);
    } finally {
      if (lockAcquired) await this.lock.release();
    }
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
      const planningSnapshots = this.filterSnapshotsForPlanning(state.baseline, local, cloud);
      const diff = this.diffEngine.compareBoth(planningSnapshots.baseline, planningSnapshots.local, planningSnapshots.cloud, this.settings.mtimeToleranceMs, this.getDiffOptions());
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
      if (!this.diffEngine.areEquivalentForBaselineInitialization(local, cloud, this.settings.strictHash, this.settings.mtimeToleranceMs)) {
        const localVsCloud = this.diffEngine.compareSnapshot(local, cloud, this.settings.mtimeToleranceMs, this.getDiffOptions());
        const cloudVsLocal = this.diffEngine.compareSnapshot(cloud, local, this.settings.mtimeToleranceMs, this.getDiffOptions());
        const summary = this.formatDiffSummary(localVsCloud, cloudVsLocal);
        this.logger.warn(this.t("baselineInitBlockedLog"), { summary, localVsCloud, cloudVsLocal });
        new Notice(this.t("baselineInitBlockedNotice"));
        return false;
      }
      const state: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: this.diffEngine.createBaselineFromEquivalentSnapshots(local, cloud, this.settings.strictHash),
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: "initial",
        lastRunSummary: this.t("baselineInitialSummary")
      };
      await this.stateStore.saveState(state);
      this.cachedState = state;
      this.logger.info(this.t("baselineSavedLog"), { overwritten: true, strictHash: this.settings.strictHash });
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
      await this.confirmAndExecutePreparedPlan(prepared);
    } catch (error) {
      this.handleError(this.t("syncFailed"), error);
    }
  }

  private showSyncActionModal(): void {
    new SyncActionModal(this.app, this.t, this.settings.enableAssistedReconcile, (action) => {
      if (action === "reconcile") {
        void this.runReconcile();
        return;
      }
      void this.runSync(action);
    }).open();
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
      const diff = this.diffEngine.compareBoth(baseline, local, cloud, this.settings.mtimeToleranceMs, this.getDiffOptions());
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

      const prepared = await this.resolvePreparedPlanForExecution(await this.preparePlan(direction));
      if (!prepared) return;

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
      const baselineSnapshots = this.filterSnapshotsForBaselineUpdate(rescanned.local, rescanned.cloud);
      if (
        !this.diffEngine.areEquivalentForBaselineInitialization(
          baselineSnapshots.local,
          baselineSnapshots.cloud,
          this.settings.strictHash,
          this.settings.mtimeToleranceMs
        )
      ) {
        throw new SafeSyncError(this.t("suspiciousRescan"));
      }
      const newState: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: this.diffEngine.createBaselineFromEquivalentSnapshots(
          prepared.plan.direction === "upload" ? baselineSnapshots.local : baselineSnapshots.cloud,
          prepared.plan.direction === "upload" ? baselineSnapshots.cloud : baselineSnapshots.local,
          this.settings.strictHash
        ),
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: prepared.plan.direction,
        lastKnownRobocopyExitCode: result.exitCode ?? undefined,
        lastRunSummary: this.t("syncCompletedSummary", { direction: prepared.plan.direction, detail: this.describeRobocopyExitCode(result.exitCode) })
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

  private async runReconcile(): Promise<void> {
    let lockAcquired = false;
    try {
      this.assertWindows();
      if (!this.settings.enableAssistedReconcile) throw new SafeSyncError(this.t("reconcileDisabled"));
      await this.validatePathsOrThrow();
      const existingLock = await this.lock.getActiveLock();
      if (existingLock) throw new SafeSyncError(this.t("activeLock", { startedAt: existingLock.startedAt }));

      const prepared = await this.prepareReconcilePlan();
      const accepted = await this.confirmReconcilePlan(prepared.plan);
      if (!accepted) return;

      await this.lock.acquire("reconcile");
      lockAcquired = true;
      if (prepared.plan.overwriteLocal.length + prepared.plan.overwriteCloud.length > 0) {
        if (!this.settings.backupPath.trim()) throw new SafeSyncError(this.t("missingBackupPath"));
        await this.backup.backupReconcileOverwrites({
          localPath: this.settings.localPath,
          cloudPath: this.settings.cloudPath,
          overwriteLocal: prepared.plan.overwriteLocal,
          overwriteCloud: prepared.plan.overwriteCloud,
          backupRoot: this.settings.backupPath
        });
      }

      await this.reconcileExecutor.run(prepared.plan);
      const rescanned = await this.scanBoth();
      const baselineSnapshots = this.filterSnapshotsForBaselineUpdate(rescanned.local, rescanned.cloud);
      if (
        !this.diffEngine.areEquivalentForBaselineInitialization(
          baselineSnapshots.local,
          baselineSnapshots.cloud,
          this.settings.strictHash,
          this.settings.mtimeToleranceMs
        )
      ) {
        throw new SafeSyncError(this.t("reconcileSuspiciousRescan"));
      }
      const newState: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: this.diffEngine.createBaselineFromEquivalentSnapshots(baselineSnapshots.local, baselineSnapshots.cloud, this.settings.strictHash),
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: "reconcile",
        lastRunSummary: this.t("reconcileCompletedSummary")
      };
      await this.stateStore.saveState(newState);
      this.cachedState = newState;
      this.logger.info(this.t("reconcileBaselineUpdated"));
      new Notice(this.t("reconcileCompletedNotice"));
    } catch (error) {
      this.handleError(this.t("reconcileFailed"), error);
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

  private showPlan(plan: SyncPlan): Promise<PlanModalResult> {
    return new Promise((resolve) => new PlanModal(this.app, plan, this.t, resolve).open());
  }

  private async preparePlan(direction: SyncDirection): Promise<PreparedSyncPlan> {
    const state = await this.stateStore.loadState(this.settings);
    this.cachedState = state;
    const { local, cloud } = await this.scanBoth();
    const planningSnapshots = state.baseline ? this.filterSnapshotsForPlanning(state.baseline, local, cloud) : undefined;
    const diff = planningSnapshots
      ? this.diffEngine.compareBoth(planningSnapshots.baseline, planningSnapshots.local, planningSnapshots.cloud, this.settings.mtimeToleranceMs, this.getDiffOptions())
      : undefined;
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

  private async prepareReconcilePlan(): Promise<{ state: SyncState; diff?: SyncDiff; plan: ReconcilePlan }> {
    const state = await this.stateStore.loadState(this.settings);
    this.cachedState = state;
    const { local, cloud } = await this.scanBoth();
    const planningSnapshots = state.baseline ? this.filterSnapshotsForPlanning(state.baseline, local, cloud) : undefined;
    const diff = planningSnapshots
      ? this.diffEngine.compareBoth(planningSnapshots.baseline, planningSnapshots.local, planningSnapshots.cloud, this.settings.mtimeToleranceMs, this.getDiffOptions())
      : undefined;
    const plan = this.reconcilePlanner.createPlan({
      diff,
      hasBaseline: Boolean(state.baseline),
      localPath: this.settings.localPath,
      cloudPath: this.settings.cloudPath,
      messages: this.getReconcileMessages()
    });
    this.logger.info(this.t("reconcileGenerated"), {
      decision: plan.decision,
      reasons: plan.reasons,
      localToCloud: plan.localToCloud.map((job) => job.relativePath),
      cloudToLocal: plan.cloudToLocal.map((job) => job.relativePath),
      conflicts: plan.conflictFiles,
      configConflictsResolvedFromLocal: plan.configConflictFiles,
      deleted: plan.deletedFiles,
      diff: diff ? summarizeDiff(diff) : this.t("noBaselineShort")
    });
    return { state, diff, plan };
  }

  private async confirmAndExecutePreparedPlan(prepared: PreparedSyncPlan): Promise<void> {
    let lockAcquired = false;
    try {
      const existingLock = await this.lock.getActiveLock();
      if (existingLock) throw new SafeSyncError(this.t("activeLock", { startedAt: existingLock.startedAt }));

      const executable = await this.resolvePreparedPlanForExecution(prepared);
      if (!executable) return;
      prepared = executable;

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
      const baselineSnapshots = this.filterSnapshotsForBaselineUpdate(rescanned.local, rescanned.cloud);
      if (
        !this.diffEngine.areEquivalentForBaselineInitialization(
          baselineSnapshots.local,
          baselineSnapshots.cloud,
          this.settings.strictHash,
          this.settings.mtimeToleranceMs
        )
      ) {
        throw new SafeSyncError(this.t("suspiciousRescan"));
      }
      const newState: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: this.diffEngine.createBaselineFromEquivalentSnapshots(
          prepared.plan.direction === "upload" ? baselineSnapshots.local : baselineSnapshots.cloud,
          prepared.plan.direction === "upload" ? baselineSnapshots.cloud : baselineSnapshots.local,
          this.settings.strictHash
        ),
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

  private async resolvePreparedPlanForExecution(prepared: PreparedSyncPlan): Promise<PreparedSyncPlan | undefined> {
    const result = await this.confirmPreparedPlan(prepared.plan);
    if (result === "cancel") return undefined;
    if (result === "execute") return prepared;

    await this.confirmAndExecuteConflictOverwrite(prepared, result);
    return undefined;
  }

  private async confirmAndExecuteConflictOverwrite(prepared: PreparedSyncPlan, direction: SyncDirection): Promise<void> {
    const sourceChanges = direction === "upload" ? prepared.plan.localChanges : prepared.plan.cloudChanges;
    const targetChanges = direction === "upload" ? prepared.plan.cloudChanges : prepared.plan.localChanges;
    const affectedFiles = uniqueCaseInsensitive([...changedFiles(sourceChanges), ...changedFiles(targetChanges)]);
    if (affectedFiles.length === 0) {
      new Notice(this.t("syncNotExecuted"));
      return;
    }

    const confirmPlan = this.createConflictOverwriteConfirmPlan(prepared.plan, direction, affectedFiles);
    if (!(await this.showStrongConfirmation(confirmPlan))) {
      this.logger.warn(this.t("destructiveConfirmationCancelledLog"));
      new Notice(this.t("destructiveConfirmationCancelledNotice"));
      return;
    }

    let lockAcquired = false;
    try {
      await this.lock.acquire(direction);
      lockAcquired = true;
      if (!this.settings.backupPath.trim()) throw new SafeSyncError(this.t("missingBackupPath"));
      const backupFiles = await this.getPointOverwriteBackupFiles(affectedFiles, direction);
      await this.backup.backupReconcileOverwrites({
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        overwriteLocal: direction === "download" ? backupFiles : [],
        overwriteCloud: direction === "upload" ? backupFiles : [],
        backupRoot: this.settings.backupPath
      });

      this.logger.info(this.t("conflictOverwriteStarted"), { direction, files: affectedFiles });
      await this.overwriteFilesFromAuthoritativeSource(affectedFiles, direction);

      const rescanned = await this.scanBoth();
      const baselineSnapshots = this.filterSnapshotsForBaselineUpdate(rescanned.local, rescanned.cloud);
      if (
        !this.diffEngine.areEquivalentForBaselineInitialization(
          baselineSnapshots.local,
          baselineSnapshots.cloud,
          this.settings.strictHash,
          this.settings.mtimeToleranceMs
        )
      ) {
        this.logger.warn(this.t("conflictOverwriteCompletedWithoutBaseline"), { direction });
        new Notice(this.t("conflictOverwriteCompletedWithoutBaseline"));
        return;
      }

      const newState: SyncState = {
        version: CURRENT_STATE_VERSION,
        localPath: this.settings.localPath,
        cloudPath: this.settings.cloudPath,
        baseline: this.diffEngine.createBaselineFromEquivalentSnapshots(baselineSnapshots.local, baselineSnapshots.cloud, this.settings.strictHash),
        lastSuccessfulSyncAt: nowIso(),
        lastDirection: "reconcile",
        lastRunSummary: this.t("conflictOverwriteCompletedSummary")
      };
      await this.stateStore.saveState(newState);
      this.cachedState = newState;
      this.logger.info(this.t("conflictOverwriteBaselineUpdated"));
      new Notice(this.t("conflictOverwriteCompletedNotice"));
    } finally {
      if (lockAcquired) await this.lock.release();
    }
  }

  private createConflictOverwriteConfirmPlan(plan: SyncPlan, direction: SyncDirection, affectedFiles: string[]): SyncPlan {
    const sourceChanges = direction === "upload" ? plan.localChanges : plan.cloudChanges;
    const targetChanges = direction === "upload" ? plan.cloudChanges : plan.localChanges;
    return {
      ...plan,
      direction,
      sourceLabel: direction === "upload" ? "local" : "cloud",
      targetLabel: direction === "upload" ? "cloud" : "local",
      sourcePath: direction === "upload" ? this.settings.localPath : this.settings.cloudPath,
      targetPath: direction === "upload" ? this.settings.cloudPath : this.settings.localPath,
      decision: "allowed",
      reasons: [this.t("conflictOverwriteOnlyReason")],
      destructive: sourceChanges.deleted.length > 0 || targetChanges.added.length > 0,
      requiresStrongConfirmation: true,
      strongConfirmationWord: "CONFIRMAR",
      overwritesTargetChanges: true,
      canForceOverwriteTargetChanges: false,
      sourceChanges,
      targetChanges,
      affectedFiles
    };
  }

  private async getPointOverwriteBackupFiles(affectedFiles: string[], direction: SyncDirection): Promise<string[]> {
    const targetRoot = direction === "upload" ? this.settings.cloudPath : this.settings.localPath;
    const existingFiles: string[] = [];
    for (const relativePath of affectedFiles) {
      const targetPath = safeJoin(targetRoot, relativePath);
      try {
        const stat = await fs.stat(targetPath);
        if (stat.isFile()) existingFiles.push(relativePath);
      } catch {
        // Si el archivo no existe en el destino, no hay nada que respaldar.
      }
    }
    return existingFiles;
  }

  private async overwriteFilesFromAuthoritativeSource(affectedFiles: string[], direction: SyncDirection): Promise<void> {
    const sourceRoot = direction === "upload" ? this.settings.localPath : this.settings.cloudPath;
    const targetRoot = direction === "upload" ? this.settings.cloudPath : this.settings.localPath;
    const jobDirection = direction === "upload" ? "local-to-cloud" : "cloud-to-local";
    const copyJobs: ReconcileCopyJob[] = [];
    const deleteTargets: string[] = [];

    for (const relativePath of affectedFiles) {
      const sourcePath = safeJoin(sourceRoot, relativePath);
      try {
        const stat = await fs.stat(sourcePath);
        if (stat.isFile()) {
          copyJobs.push({
            relativePath,
            sourceRoot,
            targetRoot,
            sourcePath,
            targetPath: safeJoin(targetRoot, relativePath),
            direction: jobDirection
          });
          continue;
        }
      } catch {
        // El lado elegido no tiene este archivo; el destino debe reflejar esa ausencia.
      }
      deleteTargets.push(relativePath);
    }

    await this.reconcileExecutor.runJobs(copyJobs);
    for (const relativePath of deleteTargets) {
      const targetPath = safeJoin(targetRoot, relativePath);
      await fs.rm(targetPath, { force: true });
      this.logger.info("Archivo eliminado durante sobrescritura puntual.", { direction, relativePath });
    }
  }

  private async confirmPreparedPlan(plan: SyncPlan): Promise<PlanModalResult> {
    if (plan.decision === "noop") {
      new Notice(this.t("noChanges"));
      return "cancel";
    }
    const result = await this.showPlan(plan);
    if (result !== "execute" || plan.decision !== "allowed") {
      if (result === "upload" || result === "download") return result;
      new Notice(this.t("syncNotExecuted"));
      return "cancel";
    }
    if (plan.requiresStrongConfirmation && !(await this.showStrongConfirmation(plan))) {
      this.logger.warn(this.t("destructiveConfirmationCancelledLog"));
      new Notice(this.t("destructiveConfirmationCancelledNotice"));
      return "cancel";
    }
    return "execute";
  }

  private async confirmReconcilePlan(plan: ReconcilePlan): Promise<boolean> {
    const accepted = await new Promise<boolean>((resolve) => new ReconcileModal(this.app, plan, this.t, resolve).open());
    if (plan.decision === "noop") {
      new Notice(this.t("noChanges"));
      return false;
    }
    if (plan.decision !== "allowed") {
      return false;
    }
    if (!accepted) {
      new Notice(this.t("reconcileNotExecuted"));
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

  private getReconcileMessages(): {
    noBaseline: string;
    noBothSides: string;
    conflictFiles: string;
    deletedFiles: string;
    ambiguousAdditions: string;
  } {
    return {
      noBaseline: this.t("reconcileNoBaseline"),
      noBothSides: this.t("reconcileNoBothSides"),
      conflictFiles: this.t("reconcileConflictReason"),
      deletedFiles: this.t("reconcileDeletedReason"),
      ambiguousAdditions: this.t("reconcileAmbiguousAdditionsReason")
    };
  }

  private getRobocopyOptions(): { excludedFiles: string[]; excludedFolders: string[] } {
    return {
      excludedFiles: this.settings.excludedFiles,
      excludedFolders: this.settings.excludedFolders
    };
  }

  private filterSnapshotsForPlanning(baseline: Snapshot, local: Snapshot, cloud: Snapshot): { baseline: Snapshot; local: Snapshot; cloud: Snapshot } {
    const planningSettings = withObsidianIgnored(this.settings);
    return {
      baseline: filterSnapshotForNotice(baseline, planningSettings),
      local: filterSnapshotForNotice(local, planningSettings),
      cloud: filterSnapshotForNotice(cloud, planningSettings)
    };
  }

  private filterSnapshotsForBaselineUpdate(local: Snapshot, cloud: Snapshot): { local: Snapshot; cloud: Snapshot } {
    const planningSettings = withObsidianIgnored(this.settings);
    return {
      local: filterSnapshotForNotice(local, planningSettings),
      cloud: filterSnapshotForNotice(cloud, planningSettings)
    };
  }

  private getDiffOptions(): { ignoreMtimeForFiles: string[] } {
    return {
      ignoreMtimeForFiles: this.settings.ignoreMtimeForFiles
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

function summarizeDiff(diff: Pick<SyncDiff, "local" | "cloud">): unknown {
  return {
    local: summarizeSideChanges(diff.local),
    cloud: summarizeSideChanges(diff.cloud)
  };
}

function summarizeSideChanges(changes: { added: string[]; modified: string[]; deleted: string[] }): unknown {
  return {
    total: countChanges(changes),
    added: changes.added,
    modified: changes.modified,
    deleted: changes.deleted
  };
}

function changedFiles(changes: { added: string[]; modified: string[]; deleted: string[] }): string[] {
  return unique([...changes.added, ...changes.modified, ...changes.deleted]);
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values)).sort();
}

function uniqueCaseInsensitive(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const normalized = value.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(value);
  }
  return result.sort((left, right) => left.localeCompare(right));
}

function safeJoin(rootPath: string, relativePath: string): string {
  const root = path.resolve(rootPath);
  const normalized = normalizeRelativePath(relativePath);
  const joined = path.resolve(root, normalized);
  if (joined !== root && !joined.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Ruta fuera del directorio permitido: ${relativePath}`);
  }
  return joined;
}

function mergeUnique(left: string[], right: string[]): string[] {
  return Array.from(new Set([...left, ...right]));
}

function removeItems(left: string[], right: string[]): string[] {
  const normalizedRight = new Set(right.map((item) => item.toLowerCase()));
  return left.filter((item) => !normalizedRight.has(item.toLowerCase()));
}
