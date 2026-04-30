export interface SafeManualSyncSettings {
  localPath: string;
  cloudPath: string;
  backupPath: string;
  robocopyFlags: string[];
  excludedFiles: string[];
  excludedFolders: string[];
  ignoreMtimeForFiles: string[];
  strictHash: boolean;
  mtimeToleranceMs: number;
  backupBeforeDestructiveSync: boolean;
  warnBeforeClosingWithChanges: boolean;
  enableAssistedReconcile: boolean;
}

export const DEFAULT_SETTINGS: SafeManualSyncSettings = {
  localPath: "",
  cloudPath: "",
  backupPath: "C:\\Obsidian\\.safe-manual-sync-backups",
  robocopyFlags: ["/MIR", "/FFT", "/R:1", "/W:1", "/XJ", "/NP", "/TEE"],
  excludedFiles: [],
  excludedFolders: ["node_modules", ".git"],
  ignoreMtimeForFiles: [
    ".obsidian/app.json",
    ".obsidian/appearance.json",
    ".obsidian/community-plugins.json",
    ".obsidian/core-plugins.json",
    ".obsidian/workspace.json",
    ".obsidian/workspace-mobile.json",
    ".obsidian/workspace*.json"
  ],
  strictHash: false,
  mtimeToleranceMs: 2000,
  backupBeforeDestructiveSync: true,
  warnBeforeClosingWithChanges: true,
  enableAssistedReconcile: true
};

export function parseList(value: string): string[] {
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function stringifyList(value: string[]): string {
  return value.join("\n");
}
