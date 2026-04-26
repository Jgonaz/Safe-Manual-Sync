export interface SafeManualSyncSettings {
  localPath: string;
  cloudPath: string;
  backupPath: string;
  robocopyFlags: string[];
  excludedFiles: string[];
  excludedFolders: string[];
  strictHash: boolean;
  mtimeToleranceMs: number;
  backupBeforeDestructiveSync: boolean;
}

export const DEFAULT_SETTINGS: SafeManualSyncSettings = {
  localPath: "C:\\Obsidian\\Vault",
  cloudPath: "C:\\Users\\jgona\\iCloudDrive\\Obsidian\\Vault",
  backupPath: "C:\\Obsidian\\.safe-sync-backups",
  robocopyFlags: ["/MIR", "/FFT", "/R:1", "/W:1", "/XJ", "/NP", "/TEE"],
  excludedFiles: [],
  excludedFolders: ["node_modules", ".git", ".obsidian/plugins/safe-manual-sync"],
  strictHash: false,
  mtimeToleranceMs: 2000,
  backupBeforeDestructiveSync: true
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
