import type { FileSnapshot, Snapshot } from "../snapshot/snapshot-types";
import { matchesRelativeFileRule } from "../snapshot/ignore-rules";
import type { SideChanges, SyncDiff } from "./diff-types";

export interface DiffOptions {
  ignoreMtimeForFiles?: string[];
}

export class DiffEngine {
  compareSnapshot(baseline: Snapshot, current: Snapshot, mtimeToleranceMs: number, options: DiffOptions = {}): SideChanges {
    const added: string[] = [];
    const modified: string[] = [];
    const deleted: string[] = [];
    const unchanged: string[] = [];
    const keys = new Set([...Object.keys(baseline.files), ...Object.keys(current.files)]);

    for (const key of Array.from(keys).sort()) {
      const before = baseline.files[key];
      const now = current.files[key];
      if (!before && now) {
        added.push(now.relativePath);
      } else if (before && !now) {
        deleted.push(before.relativePath);
      } else if (before && now && this.isModified(before, now, mtimeToleranceMs, options)) {
        modified.push(now.relativePath);
      } else if (before) {
        unchanged.push(before.relativePath);
      }
    }

    return { added, modified, deleted, unchanged, hasChanges: added.length + modified.length + deleted.length > 0 };
  }

  compareBoth(baseline: Snapshot, local: Snapshot, cloud: Snapshot, mtimeToleranceMs: number, options: DiffOptions = {}): SyncDiff {
    const localChanges = this.compareSnapshot(baseline, local, mtimeToleranceMs, options);
    const cloudChanges = this.compareSnapshot(baseline, cloud, mtimeToleranceMs, options);
    this.suppressEquivalentLenientAdditions(baseline, local, cloud, localChanges, cloudChanges, options);
    this.suppressEquivalentTwoSidedModifications(local, cloud, localChanges, cloudChanges);

    return {
      baseline,
      local: localChanges,
      cloud: cloudChanges
    };
  }

  areEquivalent(left: Snapshot, right: Snapshot, mtimeToleranceMs: number, options: DiffOptions = {}): boolean {
    return !this.compareSnapshot(left, right, mtimeToleranceMs, options).hasChanges && !this.compareSnapshot(right, left, mtimeToleranceMs, options).hasChanges;
  }

  areEquivalentForBaselineInitialization(left: Snapshot, right: Snapshot, strictHash: boolean, mtimeToleranceMs: number): boolean {
    void strictHash;
    void mtimeToleranceMs;
    const leftKeys = Object.keys(left.files).sort();
    const rightKeys = Object.keys(right.files).sort();
    if (leftKeys.length !== rightKeys.length) return false;

    for (const key of leftKeys) {
      const leftFile = left.files[key];
      const rightFile = right.files[key];
      if (!rightFile) return false;
      if (leftFile.size !== rightFile.size) return false;
      if ((leftFile.hash || rightFile.hash) && leftFile.hash !== rightFile.hash) return false;
    }
    return true;
  }

  createBaselineFromEquivalentSnapshots(left: Snapshot, right: Snapshot, strictHash: boolean): Snapshot {
    const files: Record<string, FileSnapshot> = {};

    for (const [key, leftFile] of Object.entries(left.files)) {
      const rightFile = right.files[key];
      const acceptedMtimeMs = strictHash || !rightFile ? undefined : uniqueNumbers([leftFile.mtimeMs, rightFile.mtimeMs]);
      files[key] = {
        ...leftFile,
        acceptedMtimeMs: acceptedMtimeMs && acceptedMtimeMs.length > 1 ? acceptedMtimeMs : undefined
      };
    }

    return { ...left, files };
  }

  private isModified(before: FileSnapshot, now: FileSnapshot, mtimeToleranceMs: number, options: DiffOptions): boolean {
    if (before.size !== now.size) return true;
    if (before.hash || now.hash) return before.hash !== now.hash;
    if (matchesRelativeFileRule(now.relativePath, options.ignoreMtimeForFiles ?? [])) return false;
    if (this.isMtimeModified(before, now, mtimeToleranceMs)) return true;
    return false;
  }

  private isMtimeModified(before: FileSnapshot, now: FileSnapshot, mtimeToleranceMs: number): boolean {
    const acceptedMtimeMs = before.acceptedMtimeMs && before.acceptedMtimeMs.length > 0 ? before.acceptedMtimeMs : [before.mtimeMs];
    return acceptedMtimeMs.every((mtimeMs) => Math.abs(mtimeMs - now.mtimeMs) > mtimeToleranceMs);
  }

  private suppressEquivalentLenientAdditions(
    baseline: Snapshot,
    local: Snapshot,
    cloud: Snapshot,
    localChanges: SideChanges,
    cloudChanges: SideChanges,
    options: DiffOptions
  ): void {
    const ignoreMtimeForFiles = options.ignoreMtimeForFiles ?? [];
    if (ignoreMtimeForFiles.length === 0) return;

    for (const relativePath of [...localChanges.added]) {
      const key = relativePath.toLowerCase();
      if (baseline.files[key]) continue;
      if (!cloudChanges.added.some((cloudPath) => cloudPath.toLowerCase() === key)) continue;
      if (!matchesRelativeFileRule(relativePath, ignoreMtimeForFiles)) continue;
      const localFile = local.files[key];
      const cloudFile = cloud.files[key];
      if (!localFile || !cloudFile || !haveSameContentSignal(localFile, cloudFile)) continue;

      removeValue(localChanges.added, relativePath);
      removeValue(cloudChanges.added, cloudFile.relativePath);
      localChanges.unchanged.push(localFile.relativePath);
      cloudChanges.unchanged.push(cloudFile.relativePath);
    }

    refreshHasChanges(localChanges);
    refreshHasChanges(cloudChanges);
  }

  private suppressEquivalentTwoSidedModifications(local: Snapshot, cloud: Snapshot, localChanges: SideChanges, cloudChanges: SideChanges): void {
    for (const relativePath of [...localChanges.modified]) {
      const key = relativePath.toLowerCase();
      const cloudPath = cloudChanges.modified.find((item) => item.toLowerCase() === key);
      if (!cloudPath) continue;

      const localFile = local.files[key];
      const cloudFile = cloud.files[key];
      if (!localFile || !cloudFile || !haveSameContentSignal(localFile, cloudFile)) continue;

      removeValue(localChanges.modified, relativePath);
      removeValue(cloudChanges.modified, cloudPath);
      localChanges.unchanged.push(localFile.relativePath);
      cloudChanges.unchanged.push(cloudFile.relativePath);
    }

    refreshHasChanges(localChanges);
    refreshHasChanges(cloudChanges);
  }
}

function uniqueNumbers(values: number[]): number[] {
  return Array.from(new Set(values));
}

function haveSameContentSignal(left: FileSnapshot, right: FileSnapshot): boolean {
  if (left.size !== right.size) return false;
  if (left.hash || right.hash) return left.hash === right.hash;
  return true;
}

function removeValue(values: string[], value: string): void {
  const normalized = value.toLowerCase();
  const index = values.findIndex((item) => item.toLowerCase() === normalized);
  if (index >= 0) values.splice(index, 1);
}

function refreshHasChanges(changes: SideChanges): void {
  changes.hasChanges = changes.added.length + changes.modified.length + changes.deleted.length > 0;
}
