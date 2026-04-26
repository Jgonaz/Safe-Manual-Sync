import { promises as fs } from "fs";
import * as path from "path";
import type { Logger } from "../logging/logger";

export interface PathValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function normalizeRelativePath(value: string): string {
  return value.replace(/\\/g, "/").replace(/^\/+/, "");
}

export function normalizeAbsoluteForCompare(value: string): string {
  return path.resolve(value).replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

export function isPathInside(parent: string, child: string): boolean {
  const parentNorm = normalizeAbsoluteForCompare(parent);
  const childNorm = normalizeAbsoluteForCompare(child);
  return childNorm === parentNorm || childNorm.startsWith(`${parentNorm}/`);
}

export async function validateSyncPaths(localPath: string, cloudPath: string, logger?: Logger): Promise<PathValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  await validateDirectory(localPath, "local", errors);
  await validateDirectory(cloudPath, "iCloud", errors);

  const localNorm = normalizeAbsoluteForCompare(localPath);
  const cloudNorm = normalizeAbsoluteForCompare(cloudPath);
  if (localNorm === cloudNorm) errors.push("Las rutas local e iCloud son iguales.");
  if (isPathInside(localPath, cloudPath) && localNorm !== cloudNorm) errors.push("La ruta iCloud está dentro de la ruta local. Esto es peligroso con /MIR.");
  if (isPathInside(cloudPath, localPath) && localNorm !== cloudNorm) errors.push("La ruta local está dentro de la ruta iCloud. Esto es peligroso con /MIR.");

  await warnIfNotVault(localPath, "local", warnings, logger);
  await warnIfNotVault(cloudPath, "iCloud", warnings, logger);
  return { ok: errors.length === 0, errors, warnings };
}

async function validateDirectory(value: string, label: string, errors: string[]): Promise<void> {
  try {
    const stat = await fs.stat(value);
    if (!stat.isDirectory()) errors.push(`La ruta ${label} no es una carpeta: ${value}`);
  } catch {
    errors.push(`La ruta ${label} no existe o no se puede leer: ${value}`);
  }
}

async function warnIfNotVault(value: string, label: string, warnings: string[], logger?: Logger): Promise<void> {
  try {
    const stat = await fs.stat(path.join(value, ".obsidian"));
    if (!stat.isDirectory()) warnings.push(`La ruta ${label} no parece un vault de Obsidian: ${value}`);
  } catch {
    const warning = `La ruta ${label} no contiene .obsidian; se permite, pero revisa que sea el vault correcto: ${value}`;
    warnings.push(warning);
    logger?.warn(warning);
  }
}
