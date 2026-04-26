import type { SyncDiff } from "../diff/diff-types";
import type { SyncDirection, SyncPlan } from "./sync-plan-types";

interface PlanInput {
  direction: SyncDirection;
  diff?: SyncDiff;
  hasBaseline: boolean;
  localPath: string;
  cloudPath: string;
}

const EMPTY_CHANGES = { added: [], modified: [], deleted: [], unchanged: [], hasChanges: false };

export class SyncPlanner {
  createPlan(input: PlanInput): SyncPlan {
    const localChanges = input.diff?.local ?? EMPTY_CHANGES;
    const cloudChanges = input.diff?.cloud ?? EMPTY_CHANGES;
    const sourceChanges = input.direction === "upload" ? localChanges : cloudChanges;
    const targetChanges = input.direction === "upload" ? cloudChanges : localChanges;
    const reasons: string[] = [];
    const conflictFiles = findIntersection(changedFiles(localChanges), changedFiles(cloudChanges));

    if (!input.hasBaseline) reasons.push("No hay baseline fiable. Inicializa baseline antes de sincronizar.");
    if (localChanges.hasChanges && cloudChanges.hasChanges) reasons.push("Local e iCloud cambiaron desde el baseline. Se bloquea para evitar pérdida de datos.");
    if (targetChanges.hasChanges) reasons.push(input.direction === "upload" ? "iCloud cambió desde el baseline; subida bloqueada." : "Local cambió desde el baseline; bajada bloqueada.");
    if (conflictFiles.length > 0) reasons.push("Hay archivos cambiados en ambos lados.");

    const destructive = sourceChanges.deleted.length > 0;
    const sourcePath = input.direction === "upload" ? input.localPath : input.cloudPath;
    const targetPath = input.direction === "upload" ? input.cloudPath : input.localPath;
    const affectedFiles = unique([...sourceChanges.added, ...sourceChanges.modified, ...sourceChanges.deleted]);

    let decision: SyncPlan["decision"];
    if (reasons.length > 0) decision = "blocked";
    else if (!sourceChanges.hasChanges && !targetChanges.hasChanges) decision = "noop";
    else decision = "allowed";

    return {
      direction: input.direction,
      sourceLabel: input.direction === "upload" ? "local" : "cloud",
      targetLabel: input.direction === "upload" ? "cloud" : "local",
      sourcePath,
      targetPath,
      decision,
      reasons,
      destructive,
      requiresStrongConfirmation: decision === "allowed" && destructive,
      strongConfirmationWord: input.direction === "upload" ? "SUBIR" : "BAJAR",
      localChanges,
      cloudChanges,
      affectedFiles,
      conflictFiles
    };
  }
}

function changedFiles(changes: { added: string[]; modified: string[]; deleted: string[] }): string[] {
  return unique([...changes.added, ...changes.modified, ...changes.deleted]).map((file) => file.toLowerCase());
}

function findIntersection(left: string[], right: string[]): string[] {
  const rightSet = new Set(right);
  return left.filter((file) => rightSet.has(file));
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values)).sort();
}
