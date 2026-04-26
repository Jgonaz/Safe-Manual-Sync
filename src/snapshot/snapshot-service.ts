import { promises as fs } from "fs";
import * as path from "path";
import type { Logger } from "../logging/logger";
import { nowIso } from "../utils/time";
import { isPathInside, normalizeRelativePath } from "../utils/paths";
import { HashService } from "./hash-service";
import { shouldIgnoreRelativePath } from "./ignore-rules";
import type { FileSnapshot, Snapshot, SnapshotOptions } from "./snapshot-types";

export class SnapshotService {
  private readonly hashService = new HashService();

  constructor(private readonly logger: Logger) {}

  async scan(rootPath: string, options: SnapshotOptions): Promise<Snapshot> {
    const files: Record<string, FileSnapshot> = {};
    const root = path.resolve(rootPath);
    await this.walk(root, root, files, options);
    return { createdAt: nowIso(), rootPath: root, files };
  }

  private async walk(root: string, current: string, files: Record<string, FileSnapshot>, options: SnapshotOptions): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch (error) {
      this.logger.warn(`No se pudo leer carpeta durante snapshot: ${current}`, error);
      return;
    }

    for (const entry of entries) {
      const absolutePath = path.join(current, entry.name);
      const relative = normalizeRelativePath(path.relative(root, absolutePath));
      if (this.isIgnored(root, absolutePath, relative, options)) continue;

      if (entry.isSymbolicLink()) {
        this.logger.warn(`Ignorando symlink/reparse point: ${absolutePath}`);
        continue;
      }

      if (entry.isDirectory()) {
        await this.walk(root, absolutePath, files, options);
        continue;
      }

      if (!entry.isFile()) continue;

      try {
        const stat = await fs.lstat(absolutePath);
        if (!stat.isFile() || stat.isSymbolicLink()) continue;
        const snapshot: FileSnapshot = {
          relativePath: relative,
          size: stat.size,
          mtimeMs: stat.mtimeMs
        };
        if (options.strictHash) snapshot.hash = await this.hashService.sha256(absolutePath);
        files[relative.toLowerCase()] = snapshot;
      } catch (error) {
        this.logger.warn(`Archivo omitido porque cambió durante el escaneo: ${absolutePath}`, error);
      }
    }
  }

  private isIgnored(root: string, absolutePath: string, relative: string, options: SnapshotOptions): boolean {
    if (shouldIgnoreRelativePath(relative, options.excludedFiles, options.excludedFolders)) return true;
    if (options.backupPath && isPathInside(root, options.backupPath) && isPathInside(options.backupPath, absolutePath)) return true;
    return false;
  }
}
