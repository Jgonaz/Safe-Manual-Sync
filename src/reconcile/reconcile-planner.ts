import * as path from "path";
import type { SyncDiff } from "../diff/diff-types";
import { normalizeRelativePath } from "../utils/paths";
import type { ReconcileCopyJob, ReconcilePlan } from "./reconcile-plan-types";

interface ReconcilePlanInput {
  diff?: SyncDiff;
  hasBaseline: boolean;
  localPath: string;
  cloudPath: string;
  messages?: {
    noBaseline: string;
    noBothSides: string;
    conflictFiles: string;
    deletedFiles: string;
  };
}

export class ReconcilePlanner {
  createPlan(input: ReconcilePlanInput): ReconcilePlan {
    const localChanges = input.diff?.local ?? EMPTY_CHANGES;
    const cloudChanges = input.diff?.cloud ?? EMPTY_CHANGES;
    const messages = input.messages ?? {
      noBaseline: "No hay baseline fiable. Inicializa baseline antes de fusionar.",
      noBothSides: "La fusión de cambios no conflictivos solo se usa cuando hay cambios en ambos lados.",
      conflictFiles: "Hay archivos cambiados en ambos lados.",
      deletedFiles: "Hay borrados en local o iCloud. La fusión de cambios no conflictivos no los resuelve."
    };
    const reasons: string[] = [];
    const sameSideChangedFiles = findIntersection(changedFiles(localChanges), changedFiles(cloudChanges));
    const configConflictFiles = sameSideChangedFiles.filter(isObsidianConfigPath);
    const configConflictSet = new Set(configConflictFiles);
    const conflictFiles = sameSideChangedFiles.filter((relativePath) => !isObsidianConfigPath(relativePath));
    const deletedFiles = unique([...localChanges.deleted, ...cloudChanges.deleted]);

    if (!input.hasBaseline) reasons.push(messages.noBaseline);
    if (!localChanges.hasChanges || !cloudChanges.hasChanges) reasons.push(messages.noBothSides);
    if (conflictFiles.length > 0) reasons.push(messages.conflictFiles);
    if (deletedFiles.length > 0) reasons.push(messages.deletedFiles);

    const localCopyFiles = unique([...localChanges.added, ...localChanges.modified]);
    const cloudCopyFiles = unique([...cloudChanges.added, ...cloudChanges.modified].filter((relativePath) => !configConflictSet.has(relativePath.toLowerCase())));
    const localToCloud = localCopyFiles.map((relativePath) => createCopyJob(input.localPath, input.cloudPath, relativePath, "local-to-cloud"));
    const cloudToLocal = cloudCopyFiles.map((relativePath) => createCopyJob(input.cloudPath, input.localPath, relativePath, "cloud-to-local"));
    const decision = reasons.length > 0 ? "blocked" : localToCloud.length + cloudToLocal.length === 0 ? "noop" : "allowed";

    return {
      decision,
      reasons,
      localPath: input.localPath,
      cloudPath: input.cloudPath,
      localChanges,
      cloudChanges,
      localToCloud,
      cloudToLocal,
      overwriteLocal: cloudChanges.modified.filter((relativePath) => !configConflictSet.has(relativePath.toLowerCase())),
      overwriteCloud: localChanges.modified,
      conflictFiles,
      configConflictFiles,
      deletedFiles,
      affectedFiles: unique([...localCopyFiles, ...cloudCopyFiles])
    };
  }
}

const EMPTY_CHANGES = { added: [], modified: [], deleted: [], unchanged: [], hasChanges: false };

function createCopyJob(sourceRoot: string, targetRoot: string, relativePath: string, direction: ReconcileCopyJob["direction"]): ReconcileCopyJob {
  const normalized = normalizeRelativePath(relativePath);
  return {
    relativePath: normalized,
    sourceRoot,
    targetRoot,
    sourcePath: path.resolve(sourceRoot, normalized),
    targetPath: path.resolve(targetRoot, normalized),
    direction
  };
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

function isObsidianConfigPath(relativePath: string): boolean {
  return relativePath.replace(/\\/g, "/").toLowerCase().startsWith(".obsidian/");
}
