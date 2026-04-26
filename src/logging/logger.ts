import { nowIso } from "../utils/time";

export type LogLevel = "info" | "warn" | "error";

export interface LogEntry {
  at: string;
  level: LogLevel;
  message: string;
  detail?: string;
}

export class Logger {
  private entries: LogEntry[] = [];

  info(message: string, detail?: unknown): void {
    this.add("info", message, detail);
  }

  warn(message: string, detail?: unknown): void {
    this.add("warn", message, detail);
  }

  error(message: string, detail?: unknown): void {
    this.add("error", message, detail);
  }

  getEntries(): LogEntry[] {
    return [...this.entries];
  }

  renderText(): string {
    return this.entries.map((entry) => `[${entry.at}] ${entry.level.toUpperCase()} ${entry.message}${entry.detail ? `\n${entry.detail}` : ""}`).join("\n");
  }

  private add(level: LogLevel, message: string, detail?: unknown): void {
    this.entries.push({ at: nowIso(), level, message, detail: stringifyDetail(detail) });
    if (this.entries.length > 1000) this.entries = this.entries.slice(-1000);
  }
}

function stringifyDetail(detail: unknown): string | undefined {
  if (detail === undefined) return undefined;
  if (detail instanceof Error) return `${detail.name}: ${detail.message}\n${detail.stack ?? ""}`.trim();
  if (typeof detail === "string") return detail;
  try {
    return JSON.stringify(detail, null, 2);
  } catch {
    return String(detail);
  }
}
