import * as path from "path";
import { normalizeRelativePath } from "../utils/paths";

export function shouldIgnoreRelativePath(
  relativePath: string,
  excludedFiles: string[],
  excludedFolders: string[]
): boolean {
  const normalized = normalizeRelativePath(relativePath).toLowerCase();
  const baseName = path.posix.basename(normalized);
  const fileSet = new Set(excludedFiles.map((file) => normalizeRelativePath(file).toLowerCase()));
  if (fileSet.has(normalized) || fileSet.has(baseName)) return true;

  const folderRules = excludedFolders.map((folder) => normalizeRelativePath(folder).replace(/\/$/, "").toLowerCase());
  return folderRules.some((folder) => normalized === folder || normalized.startsWith(`${folder}/`) || normalized.includes(`/${folder}/`));
}
