export interface RobocopyResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  commandDisplay: string;
}

export interface RobocopyRunOptions {
  excludedFiles: string[];
  excludedFolders: string[];
}
