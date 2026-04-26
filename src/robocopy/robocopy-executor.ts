import { spawn } from "child_process";
import type { Logger } from "../logging/logger";
import { nowIso } from "../utils/time";
import type { RobocopyResult, RobocopyRunOptions } from "./robocopy-types";

export class RobocopyExecutor {
  constructor(private readonly logger: Logger) {}

  run(sourcePath: string, targetPath: string, flags: string[], options: RobocopyRunOptions): Promise<RobocopyResult> {
    const startedAt = nowIso();
    const startMs = Date.now();
    const excludeArgs = buildExcludeArgs(options);
    const args = [sourcePath, targetPath, ...flags, ...excludeArgs];
    const commandDisplay = ["robocopy", quote(sourcePath), quote(targetPath), ...flags, ...excludeArgs.map(quoteIfNeeded)].join(" ");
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

function quoteIfNeeded(value: string): string {
  return /\s/.test(value) ? quote(value) : value;
}

export function buildExcludeArgs(options: RobocopyRunOptions): string[] {
  const files = normalizeFileRules(options.excludedFiles);
  const folders = normalizeFolderRules(options.excludedFolders);
  return [
    ...(files.length > 0 ? ["/XF", ...files] : []),
    ...(folders.length > 0 ? ["/XD", ...folders] : [])
  ];
}

function normalizeFileRules(rules: string[]): string[] {
  return Array.from(new Set(rules.map(normalizeFileRule).filter(Boolean)));
}

function normalizeFolderRules(rules: string[]): string[] {
  return Array.from(new Set(rules.map(normalizeFolderRule).filter(Boolean)));
}

function normalizeFileRule(rule: string): string {
  const trimmed = rule.trim();
  if (!trimmed) return "";
  const windowsRule = trimmed.replace(/\//g, "\\");
  const parts = windowsRule.split("\\").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function normalizeFolderRule(rule: string): string {
  const trimmed = rule.trim();
  if (!trimmed) return "";
  const windowsRule = trimmed.replace(/\//g, "\\");
  const parts = windowsRule.split("\\").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}
