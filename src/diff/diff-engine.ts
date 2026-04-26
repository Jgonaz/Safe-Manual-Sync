import type { FileSnapshot, Snapshot } from "../snapshot/snapshot-types";
import type { SideChanges, SyncDiff } from "./diff-types";

export class DiffEngine {
  compareSnapshot(baseline: Snapshot, current: Snapshot, mtimeToleranceMs: number): SideChanges {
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
      } else if (before && now && this.isModified(before, now, mtimeToleranceMs)) {
        modified.push(now.relativePath);
      } else if (before) {
        unchanged.push(before.relativePath);
      }
    }

    return { added, modified, deleted, unchanged, hasChanges: added.length + modified.length + deleted.length > 0 };
  }

  compareBoth(baseline: Snapshot, local: Snapshot, cloud: Snapshot, mtimeToleranceMs: number): SyncDiff {
    return {
      baseline,
      local: this.compareSnapshot(baseline, local, mtimeToleranceMs),
      cloud: this.compareSnapshot(baseline, cloud, mtimeToleranceMs)
    };
  }

  areEquivalent(left: Snapshot, right: Snapshot, mtimeToleranceMs: number): boolean {
    return !this.compareSnapshot(left, right, mtimeToleranceMs).hasChanges && !this.compareSnapshot(right, left, mtimeToleranceMs).hasChanges;
  }

  private isModified(before: FileSnapshot, now: FileSnapshot, mtimeToleranceMs: number): boolean {
    if (before.size !== now.size) return true;
    if (Math.abs(before.mtimeMs - now.mtimeMs) > mtimeToleranceMs) return true;
    if (before.hash || now.hash) return before.hash !== now.hash;
    return false;
  }
}
