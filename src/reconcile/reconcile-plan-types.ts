import type { SideChanges } from "../diff/diff-types";
import type { PlanDecision } from "../planner/sync-plan-types";

export interface ReconcileCopyJob {
  relativePath: string;
  sourceRoot: string;
  targetRoot: string;
  sourcePath: string;
  targetPath: string;
  direction: "local-to-cloud" | "cloud-to-local";
}

export interface ReconcilePlan {
  decision: PlanDecision;
  reasons: string[];
  localPath: string;
  cloudPath: string;
  localChanges: SideChanges;
  cloudChanges: SideChanges;
  localToCloud: ReconcileCopyJob[];
  cloudToLocal: ReconcileCopyJob[];
  overwriteLocal: string[];
  overwriteCloud: string[];
  conflictFiles: string[];
  configConflictFiles: string[];
  deletedFiles: string[];
  affectedFiles: string[];
}
