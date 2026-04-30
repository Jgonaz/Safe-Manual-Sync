import { promises as fs } from "fs";
import * as path from "path";
import type { SyncDirection } from "../planner/sync-plan-types";
import { nowIso } from "../utils/time";

export type SyncOperation = SyncDirection | "reconcile" | "manual-backup";

export interface SyncLock {
  startedAt: string;
  direction: SyncOperation;
  pid: number;
}

export class LockService {
  private memoryLock: SyncLock | null = null;

  constructor(private readonly lockFilePath: string) {}

  async getActiveLock(): Promise<SyncLock | null> {
    if (this.memoryLock) return this.memoryLock;
    try {
      const raw = await fs.readFile(this.lockFilePath, "utf8");
      return JSON.parse(raw) as SyncLock;
    } catch {
      return null;
    }
  }

  async acquire(direction: SyncOperation): Promise<SyncLock> {
    const active = await this.getActiveLock();
    if (active) throw new Error(`Ya hay una sincronización en curso desde ${active.startedAt} (${active.direction}, pid ${active.pid}).`);
    const lock = { startedAt: nowIso(), direction, pid: process.pid };
    await fs.mkdir(path.dirname(this.lockFilePath), { recursive: true });
    await fs.writeFile(this.lockFilePath, JSON.stringify(lock, null, 2), "utf8");
    this.memoryLock = lock;
    return lock;
  }

  async release(): Promise<void> {
    this.memoryLock = null;
    try {
      await fs.unlink(this.lockFilePath);
    } catch {
      // Lock cleanup is best effort after the protected operation has ended.
    }
  }
}
