import type { Translate } from "../i18n";

export function summarizeListedFiles(items: string[], t: Translate): string[] {
  const configFiles = items.filter(isObsidianConfigPath);
  const otherFiles = items.filter((item) => !isObsidianConfigPath(item));
  return configFiles.length > 0 ? [t("affectedConfigFiles", { count: configFiles.length }), ...otherFiles] : otherFiles;
}

function isObsidianConfigPath(relativePath: string): boolean {
  return relativePath.replace(/\\/g, "/").toLowerCase().startsWith(".obsidian/");
}
