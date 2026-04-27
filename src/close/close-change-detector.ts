import { readdirSync, lstatSync } from "fs";
import * as path from "path";
import type { SafeManualSyncSettings } from "../settings/settings";
import { shouldIgnoreRelativePath } from "../snapshot/ignore-rules";
import type { FileSnapshot, Snapshot } from "../snapshot/snapshot-types";
import type { SyncState } from "../state/sync-state";
import { isPathInside, normalizeRelativePath } from "../utils/paths";

export interface CloseChangeCheck {
  hasChanges: boolean;
  localChanged: boolean;
  cloudChanged: boolean;
  reason?: string;
}

export function detectUnsyncedChangesBeforeClose(settings: SafeManualSyncSettings, state: SyncState): CloseChangeCheck {
  if (!state.baseline) return { hasChanges: false, localChanged: false, cloudChanged: false };

  try {
    const local = scanSnapshotSync(settings.localPath, settings);
    const cloud = scanSnapshotSync(settings.cloudPath, settings);
    const localChanged = snapshotChanged(state.baseline, local, settings.mtimeToleranceMs);
    const cloudChanged = snapshotChanged(state.baseline, cloud, settings.mtimeToleranceMs);
    return { hasChanges: localChanged || cloudChanged, localChanged, cloudChanged };
  } catch (error) {
    return {
      hasChanges: true,
      localChanged: true,
      cloudChanged: true,
      reason: error instanceof Error ? error.message : String(error)
    };
  }
}

function scanSnapshotSync(rootPath: string, settings: SafeManualSyncSettings): Snapshot {
  const root = path.resolve(rootPath);
  const files: Record<string, FileSnapshot> = {};
  walkSync(root, root, files, settings);
  return { createdAt: new Date().toISOString(), rootPath: root, files };
}

function walkSync(root: string, current: string, files: Record<string, FileSnapshot>, settings: SafeManualSyncSettings): void {
  const entries = readdirSync(current, { withFileTypes: true });
  for (const entry of entries) {
    const absolutePath = path.join(current, entry.name);
    const relative = normalizeRelativePath(path.relative(root, absolutePath));
    if (isIgnored(root, absolutePath, relative, settings)) continue;

    const stat = lstatSync(absolutePath);
    if (stat.isSymbolicLink()) continue;

    if (stat.isDirectory()) {
      walkSync(root, absolutePath, files, settings);
      continue;
    }
    if (!stat.isFile()) continue;

    files[relative.toLowerCase()] = {
      relativePath: relative,
      size: stat.size,
      mtimeMs: stat.mtimeMs
    };
  }
}

function isIgnored(root: string, absolutePath: string, relative: string, settings: SafeManualSyncSettings): boolean {
  if (shouldIgnoreRelativePath(relative, settings.excludedFiles, settings.excludedFolders)) return true;
  return Boolean(settings.backupPath && isPathInside(root, settings.backupPath) && isPathInside(settings.backupPath, absolutePath));
}

function snapshotChanged(baseline: Snapshot, current: Snapshot, mtimeToleranceMs: number): boolean {
  const baselinePaths = Object.keys(baseline.files);
  const currentPaths = Object.keys(current.files);
  if (baselinePaths.length !== currentPaths.length) return true;

  for (const relativePath of baselinePaths) {
    const before = baseline.files[relativePath];
    const now = current.files[relativePath];
    if (!now) return true;
    if (before.size !== now.size) return true;
    if (Math.abs(before.mtimeMs - now.mtimeMs) > mtimeToleranceMs) return true;
  }
  return false;
}
