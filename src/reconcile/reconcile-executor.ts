import { promises as fs } from "fs";
import * as path from "path";
import type { Logger } from "../logging/logger";
import { normalizeRelativePath } from "../utils/paths";
import type { ReconcileCopyJob, ReconcilePlan } from "./reconcile-plan-types";

export class ReconcileExecutor {
  constructor(private readonly logger: Logger) {}

  async run(plan: ReconcilePlan): Promise<void> {
    const jobs = [...plan.localToCloud, ...plan.cloudToLocal];
    this.logger.info("Iniciando fusión de cambios no conflictivos.", {
      localToCloud: plan.localToCloud.map((job) => job.relativePath),
      cloudToLocal: plan.cloudToLocal.map((job) => job.relativePath)
    });

    await this.runJobs(jobs);
  }

  async runJobs(jobs: ReconcileCopyJob[]): Promise<void> {
    for (const job of jobs) {
      await copyFilePreservingTimes(job);
      this.logger.info("Archivo reconciliado.", { direction: job.direction, relativePath: job.relativePath });
    }
  }
}

async function copyFilePreservingTimes(job: ReconcileCopyJob): Promise<void> {
  const source = safeJoin(job.sourceRoot, job.relativePath);
  const target = safeJoin(job.targetRoot, job.relativePath);
  const stat = await fs.stat(source);
  if (!stat.isFile()) throw new Error(`El origen no es un archivo: ${job.relativePath}`);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(source, target);
  await fs.utimes(target, stat.atime, stat.mtime);
}

function safeJoin(rootPath: string, relativePath: string): string {
  const root = path.resolve(rootPath);
  const normalized = normalizeRelativePath(relativePath);
  const joined = path.resolve(root, normalized);
  if (joined !== root && !joined.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Ruta fuera del directorio permitido: ${relativePath}`);
  }
  return joined;
}
