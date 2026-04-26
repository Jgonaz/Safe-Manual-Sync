import type { Snapshot } from "../snapshot/snapshot-types";

export interface SideChanges {
  added: string[];
  modified: string[];
  deleted: string[];
  unchanged: string[];
  hasChanges: boolean;
}

export interface SyncDiff {
  local: SideChanges;
  cloud: SideChanges;
  baseline: Snapshot;
}
