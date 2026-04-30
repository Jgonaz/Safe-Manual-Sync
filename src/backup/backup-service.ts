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

  async backupManualVault(sourcePath: string, backupRoot: string): Promise<string> {
    const stat = await fs.stat(sourcePath);
    if (!stat.isDirectory()) {
      throw new Error(`La ruta de origen no es una carpeta: ${sourcePath}`);
    }

    const backupPath = path.join(backupRoot, `${timestampForPath()}_manual`);
    this.logger.info(`Creando backup manual del vault local: ${sourcePath} -> ${backupPath}`);
    await fs.mkdir(backupPath, { recursive: true });
    await fs.cp(sourcePath, backupPath, {
      recursive: true,
      dereference: false,
      errorOnExist: false,
      force: true,
      verbatimSymlinks: true,
      filter: (source) => !source.includes(".safe-sync-backups") && !source.includes(".safe-manual-sync-backups")
    });
    await fs.writeFile(
      path.join(backupPath, "safe-manual-sync-manual-backup.json"),
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          strategy: "manual-full-local-vault",
          sourcePath
        },
        null,
        2
      ),
      "utf8"
    );
    this.logger.info(`Backup manual creado: ${backupPath}`);
    return backupPath;
  }

  async backupReconcileOverwrites(input: {
    localPath: string;
    cloudPath: string;
    overwriteLocal: string[];
    overwriteCloud: string[];
    backupRoot: string;
  }): Promise<string | undefined> {
    const files = [
      ...input.overwriteLocal.map((relativePath) => ({ root: input.localPath, side: "local", relativePath })),
      ...input.overwriteCloud.map((relativePath) => ({ root: input.cloudPath, side: "cloud", relativePath }))
    ];
    if (files.length === 0) return undefined;

    const backupPath = path.join(input.backupRoot, `${timestampForPath()}_reconcile`);
    this.logger.info(`Creando backup selectivo para reconciliación: ${backupPath}`, { files: files.length });
    await fs.mkdir(backupPath, { recursive: true });

    const copied: string[] = [];
    const missing: string[] = [];
    for (const file of files) {
      const normalized = normalizeRelativePath(file.relativePath);
      const sourcePath = safeJoin(file.root, normalized);
      const targetPath = safeJoin(path.join(backupPath, file.side), normalized);
      try {
        const stat = await fs.stat(sourcePath);
        if (!stat.isFile()) {
          missing.push(`${file.side}:${normalized}`);
          continue;
        }
        await fs.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.copyFile(sourcePath, targetPath);
        copied.push(`${file.side}:${normalized}`);
      } catch {
        missing.push(`${file.side}:${normalized}`);
      }
    }

    await fs.writeFile(
      path.join(backupPath, "safe-manual-sync-reconcile-backup.json"),
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          strategy: "reconcile-overwrites-only",
          localPath: input.localPath,
          cloudPath: input.cloudPath,
          copied,
          missing
        },
        null,
        2
      ),
      "utf8"
    );

    if (copied.length !== files.length) {
      throw new Error("No se pudo crear un backup completo de los archivos que se iban a sobrescribir.");
    }
    this.logger.info(`Backup selectivo de reconciliación creado: ${backupPath}`, { copied: copied.length });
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
