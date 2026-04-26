import { spawn } from "child_process";
import type { Logger } from "../logging/logger";
import { nowIso } from "../utils/time";
import type { RobocopyResult } from "./robocopy-types";

export class RobocopyExecutor {
  constructor(private readonly logger: Logger) {}

  run(sourcePath: string, targetPath: string, flags: string[]): Promise<RobocopyResult> {
    const startedAt = nowIso();
    const startMs = Date.now();
    const args = [sourcePath, targetPath, ...flags];
    const commandDisplay = ["robocopy", quote(sourcePath), quote(targetPath), ...flags].join(" ");
    this.logger.info(`Ejecutando: ${commandDisplay}`);

    return new Promise((resolve, reject) => {
      const child = spawn("robocopy", args, { windowsHide: true });
      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk: Buffer) => {
        const text = chunk.toString("utf8");
        stdout += text;
        this.logger.info(text.trimEnd());
      });
      child.stderr.on("data", (chunk: Buffer) => {
        const text = chunk.toString("utf8");
        stderr += text;
        this.logger.warn(text.trimEnd());
      });
      child.on("error", reject);
      child.on("close", (exitCode) => {
        const endedAt = nowIso();
        resolve({
          exitCode,
          stdout,
          stderr,
          startedAt,
          endedAt,
          durationMs: Date.now() - startMs,
          commandDisplay
        });
      });
    });
  }
}

function quote(value: string): string {
  return `"${value.replace(/"/g, '\\"')}"`;
}
