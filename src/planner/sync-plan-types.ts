import type { SideChanges } from "../diff/diff-types";

export type SyncDirection = "upload" | "download";
export type PlanDecision = "allowed" | "blocked" | "noop";

export interface SyncPlan {
  direction: SyncDirection;
  sourceLabel: "local" | "cloud";
  targetLabel: "local" | "cloud";
  sourcePath: string;
  targetPath: string;
  decision: PlanDecision;
  reasons: string[];
  destructive: boolean;
  requiresStrongConfirmation: boolean;
  strongConfirmationWord?: "SUBIR" | "BAJAR";
  localChanges: SideChanges;
  cloudChanges: SideChanges;
  sourceChanges: SideChanges;
  targetChanges: SideChanges;
  affectedFiles: string[];
  conflictFiles: string[];
}
