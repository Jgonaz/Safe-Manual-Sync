import type { SyncDiff } from "../diff/diff-types";
import type { SyncDirection, SyncPlan } from "./sync-plan-types";

interface PlanInput {
  direction: SyncDirection;
  diff?: SyncDiff;
  hasBaseline: boolean;
  localPath: string;
  cloudPath: string;
  strongConfirmationIgnoredFolders?: string[];
  messages?: {
    noBaseline: string;
    bothChanged: string;
    cloudChangedUpload: string;
    localChangedDownload: string;
    conflictFiles: string;
  };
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
    const messages = input.messages ?? {
      noBaseline: "No hay baseline fiable. Inicializa baseline antes de sincronizar.",
      bothChanged: "Local e iCloud cambiaron desde el baseline. Se bloquea para evitar pérdida de datos.",
      cloudChangedUpload: "iCloud cambió desde el baseline; subida bloqueada.",
      localChangedDownload: "Local cambió desde el baseline; bajada bloqueada.",
      conflictFiles: "Hay archivos cambiados en ambos lados."
    };

    if (!input.hasBaseline) reasons.push(messages.noBaseline);
    const hasTwoSidedChanges = localChanges.hasChanges && cloudChanges.hasChanges;
    const canForceOverwriteTargetChanges = input.hasBaseline && hasTwoSidedChanges;
    if (targetChanges.hasChanges && !hasTwoSidedChanges) reasons.push(input.direction === "upload" ? messages.cloudChangedUpload : messages.localChangedDownload);
    if (hasTwoSidedChanges) reasons.push(messages.bothChanged);

    const destructive = sourceChanges.deleted.length > 0;
    const deletedRequiringConfirmation = sourceChanges.deleted.filter(
      (relativePath) => !isInsideIgnoredFolder(relativePath, input.strongConfirmationIgnoredFolders ?? [".obsidian"])
    );
    const sourcePath = input.direction === "upload" ? input.localPath : input.cloudPath;
    const targetPath = input.direction === "upload" ? input.cloudPath : input.localPath;
    const affectedFiles = unique([...sourceChanges.added, ...sourceChanges.modified, ...sourceChanges.deleted]);

    let decision: SyncPlan["decision"];
    if (reasons.length > 0) decision = "blocked";
    else if (!sourceChanges.hasChanges && !targetChanges.hasChanges) decision = "noop";
    else decision = "allowed";

    const overwritesTargetChanges = false;

    return {
      direction: input.direction,
      sourceLabel: input.direction === "upload" ? "local" : "cloud",
      targetLabel: input.direction === "upload" ? "cloud" : "local",
      sourcePath,
      targetPath,
      decision,
      reasons,
      destructive,
      requiresStrongConfirmation: decision === "allowed" && (deletedRequiringConfirmation.length > 0 || overwritesTargetChanges),
      strongConfirmationWord: overwritesTargetChanges ? "CONFIRMAR" : input.direction === "upload" ? "SUBIR" : "BAJAR",
      overwritesTargetChanges,
      canForceOverwriteTargetChanges: decision === "blocked" && canForceOverwriteTargetChanges,
      localChanges,
      cloudChanges,
      sourceChanges,
      targetChanges,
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

function isInsideIgnoredFolder(relativePath: string, ignoredFolders: string[]): boolean {
  const normalized = normalizePath(relativePath);
  return ignoredFolders.map(normalizePath).some((folder) => normalized === folder || normalized.startsWith(`${folder}/`));
}

function normalizePath(value: string): string {
  return value.replace(/\\/g, "/").replace(/\/$/, "").toLowerCase();
}
