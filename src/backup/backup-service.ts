import { promises as fs } from "fs";
import * as path from "path";
import type { Logger } from "../logging/logger";
import type { SyncDirection } from "../planner/sync-plan-types";
import { timestampForPath } from "../utils/time";

export class BackupService {
  constructor(private readonly logger: Logger) {}

  async backupDestination(destinationPath: string, backupRoot: string, direction: SyncDirection): Promise<string> {
    const backupPath = path.join(backupRoot, `${timestampForPath()}_${direction}`);
    this.logger.info(`Creando backup del destino: ${destinationPath} -> ${backupPath}`);
    await fs.mkdir(backupPath, { recursive: true });
    await fs.cp(destinationPath, backupPath, {
      recursive: true,
      dereference: false,
      errorOnExist: false,
      force: true,
      verbatimSymlinks: true,
      filter: (source) => !source.includes(".safe-sync-backups")
    });
    this.logger.info(`Backup creado: ${backupPath}`);
    return backupPath;
  }
}
