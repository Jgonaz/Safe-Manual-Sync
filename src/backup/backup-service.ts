import { promises as fs } from "fs";
import * as path from "path";
import type { Logger } from "../logging/logger";
import type { SyncDirection, SyncPlan } from "../planner/sync-plan-types";
import { timestampForPath } from "../utils/time";
import { normalizeRelativePath } from "../utils/paths";

export class BackupService {
  constructor(private readonly logger: Logger) {}

  async backupDestructiveTargets(plan: SyncPlan, backupRoot: string): Promise<string> {
    const relativePaths = plan.sourceChanges.deleted;
    if (relativePaths.length === 0) {
      throw new Error("El plan está marcado como destructivo, pero no contiene archivos eliminados en el origen.");
    }

    const backupPath = path.join(backupRoot, `${timestampForPath()}_${plan.direction}`);
    this.logger.info(`Creando backup selectivo del destino: ${plan.targetPath} -> ${backupPath}`, { files: relativePaths.length });
    await fs.mkdir(backupPath, { recursive: true });

    const copied: string[] = [];
    const missing: string[] = [];
    for (const relativePath of relativePaths) {
      const normalized = normalizeRelativePath(relativePath);
      const sourcePath = safeJoin(plan.targetPath, normalized);
      const targetPath = safeJoin(backupPath, normalized);
      try {
        const stat = await fs.stat(sourcePath);
        if (!stat.isFile()) {
          missing.push(normalized);
          continue;
        }
        await fs.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.copyFile(sourcePath, targetPath);
        copied.push(normalized);
      } catch {
        missing.push(normalized);
      }
    }

    await fs.writeFile(
      path.join(backupPath, "safe-manual-sync-backup.json"),
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          direction: plan.direction,
          targetPath: plan.targetPath,
          strategy: "deleted-files-only",
          copied,
          missing
        },
        null,
        2
      ),
      "utf8"
    );

    if (copied.length === 0) {
      throw new Error("No se pudo copiar ningún archivo afectado al backup selectivo.");
    }
    if (missing.length > 0) {
      this.logger.warn("Algunos archivos destructivos no existían en el destino durante el backup.", { missing });
    }
    this.logger.info(`Backup selectivo creado: ${backupPath}`, { copied: copied.length, missing: missing.length });
    return backupPath;
  }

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
      filter: (source) => !source.includes(".safe-sync-backups") && !source.includes(".safe-manual-sync-backups")
    });
    this.logger.info(`Backup creado: ${backupPath}`);
    return backupPath;
  }
}

function safeJoin(rootPath: string, relativePath: string): string {
  const root = path.resolve(rootPath);
  const joined = path.resolve(root, relativePath);
  if (joined !== root && !joined.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Ruta fuera del directorio permitido: ${relativePath}`);
  }
  return joined;
}
