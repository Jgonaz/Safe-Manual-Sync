export interface FileSnapshot {
  relativePath: string;
  size: number;
  mtimeMs: number;
  acceptedMtimeMs?: number[];
  hash?: string;
}

export interface Snapshot {
  createdAt: string;
  rootPath: string;
  files: Record<string, FileSnapshot>;
}

export interface SnapshotOptions {
  strictHash: boolean;
  excludedFiles: string[];
  excludedFolders: string[];
  backupPath?: string;
}
