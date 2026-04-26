import * as path from "path";
import { normalizeRelativePath } from "../utils/paths";

export function shouldIgnoreRelativePath(
  relativePath: string,
  excludedFiles: string[],
  excludedFolders: string[]
): boolean {
  const normalized = normalizeRelativePath(relativePath).toLowerCase();
  const baseName = path.posix.basename(normalized);
  const fileRules = excludedFiles.map((file) => normalizeRelativePath(file).toLowerCase());
  if (fileRules.some((rule) => matchesFileRule(normalized, baseName, rule))) return true;

  const folderRules = excludedFolders.map((folder) => normalizeRelativePath(folder).replace(/\/$/, "").toLowerCase());
  return folderRules.some((folder) => normalized === folder || normalized.startsWith(`${folder}/`) || normalized.includes(`/${folder}/`));
}

function matchesFileRule(normalized: string, baseName: string, rule: string): boolean {
  if (!rule.includes("*")) return normalized === rule || baseName === rule;
  const pattern = wildcardToRegExp(rule);
  return pattern.test(normalized) || pattern.test(baseName);
}

function wildcardToRegExp(rule: string): RegExp {
  const escaped = rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, "i");
}
