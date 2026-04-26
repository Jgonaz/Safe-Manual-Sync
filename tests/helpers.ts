import type { Snapshot } from "../src/snapshot/snapshot-types";

export function snapshot(files: Record<string, { size: number; mtimeMs: number; hash?: string }>): Snapshot {
  const normalized: Snapshot["files"] = {};
  for (const [relativePath, value] of Object.entries(files)) {
    normalized[relativePath.toLowerCase()] = { relativePath, ...value };
  }
  return { createdAt: "2026-04-26T00:00:00.000Z", rootPath: "C:\\Vault", files: normalized };
}
