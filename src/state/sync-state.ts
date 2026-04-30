import type { Snapshot } from "../snapshot/snapshot-types";
import type { SyncDirection } from "../planner/sync-plan-types";

export interface SyncState {
  version: number;
  localPath: string;
  cloudPath: string;
  lastSuccessfulSyncAt?: string;
  lastDirection?: SyncDirection | "initial" | "reconcile";
  baseline?: Snapshot;
  lastKnownRobocopyExitCode?: number;
  lastRunSummary?: string;
}

export const CURRENT_STATE_VERSION = 1;
