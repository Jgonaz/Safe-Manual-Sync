import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import { describe, expect, it } from "vitest";
import { detectUnsyncedChangesBeforeClose, filterSnapshotForNotice, withObsidianIgnored } from "../src/close/close-change-detector";
import { DEFAULT_SETTINGS } from "../src/settings/settings";
import type { SyncState } from "../src/state/sync-state";

describe("CloseGuard", () => {
  it("detects unsynced changes before closing", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "safe-manual-sync-close-"));
    const local = path.join(root, "LocalVault");
    const cloud = path.join(root, "CloudVault");
    await fs.mkdir(local, { recursive: true });
    await fs.mkdir(cloud, { recursive: true });
    await fs.writeFile(path.join(local, "note.md"), "base", "utf8");
    await fs.writeFile(path.join(cloud, "note.md"), "base", "utf8");
    const timestamp = new Date("2026-04-27T00:00:00.000Z");
    await fs.utimes(path.join(local, "note.md"), timestamp, timestamp);
    await fs.utimes(path.join(cloud, "note.md"), timestamp, timestamp);
    const stat = await fs.stat(path.join(local, "note.md"));

    const settings = { ...DEFAULT_SETTINGS, localPath: local, cloudPath: cloud };
    const state: SyncState = {
      version: 1,
      localPath: local,
      cloudPath: cloud,
      baseline: {
        createdAt: new Date().toISOString(),
        rootPath: local,
        files: {
          "note.md": { relativePath: "note.md", size: stat.size, mtimeMs: stat.mtimeMs }
        }
      }
    };

    expect(detectUnsyncedChangesBeforeClose(settings, state).hasChanges).toBe(false);
    await fs.writeFile(path.join(local, "new.md"), "changed", "utf8");
    const result = detectUnsyncedChangesBeforeClose(settings, state);
    expect(result.hasChanges).toBe(true);
    expect(result.localChanged).toBe(true);
  });

  it("ignores .obsidian changes for close warnings", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "safe-manual-sync-close-"));
    const local = path.join(root, "LocalVault");
    const cloud = path.join(root, "CloudVault");
    await fs.mkdir(path.join(local, ".obsidian", "plugins"), { recursive: true });
    await fs.mkdir(path.join(cloud, ".obsidian", "plugins"), { recursive: true });
    await fs.writeFile(path.join(local, "note.md"), "base", "utf8");
    await fs.writeFile(path.join(cloud, "note.md"), "base", "utf8");
    await fs.writeFile(path.join(local, ".obsidian", "types.json"), "local", "utf8");
    await fs.writeFile(path.join(cloud, ".obsidian", "types.json"), "cloud", "utf8");
    await fs.writeFile(path.join(local, ".obsidian", "plugins", "data.json"), "local", "utf8");

    const timestamp = new Date("2026-04-27T00:00:00.000Z");
    await fs.utimes(path.join(local, "note.md"), timestamp, timestamp);
    await fs.utimes(path.join(cloud, "note.md"), timestamp, timestamp);
    const stat = await fs.stat(path.join(local, "note.md"));
    const obsidianStat = await fs.stat(path.join(local, ".obsidian", "types.json"));

    const settings = { ...DEFAULT_SETTINGS, localPath: local, cloudPath: cloud };
    const state: SyncState = {
      version: 1,
      localPath: local,
      cloudPath: cloud,
      baseline: {
        createdAt: new Date().toISOString(),
        rootPath: local,
        files: {
          "note.md": { relativePath: "note.md", size: stat.size, mtimeMs: stat.mtimeMs },
          ".obsidian/types.json": { relativePath: ".obsidian/types.json", size: obsidianStat.size, mtimeMs: obsidianStat.mtimeMs }
        }
      }
    };

    expect(detectUnsyncedChangesBeforeClose(settings, state).hasChanges).toBe(false);
  });

  it("filters .obsidian from old baselines when .obsidian is forced as ignored", () => {
    const settings = { ...DEFAULT_SETTINGS, excludedFolders: [] };
    const baseline = {
      createdAt: new Date().toISOString(),
      rootPath: "C:\\Vault",
      files: {
        "note.md": { relativePath: "note.md", size: 4, mtimeMs: 1000 },
        ".obsidian/types.json": { relativePath: ".obsidian/types.json", size: 5, mtimeMs: 1000 }
      }
    };

    const filtered = filterSnapshotForNotice(baseline, withObsidianIgnored(settings));

    expect(filtered.files["note.md"]).toBeDefined();
    expect(filtered.files[".obsidian/types.json"]).toBeUndefined();
  });

  it("ignores mtime-only changes for configured files before closing", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "safe-manual-sync-close-"));
    const local = path.join(root, "LocalVault");
    const cloud = path.join(root, "CloudVault");
    await fs.mkdir(path.join(local, "metadata"), { recursive: true });
    await fs.mkdir(path.join(cloud, "metadata"), { recursive: true });
    await fs.writeFile(path.join(local, "metadata", "touch.dat"), "same", "utf8");
    await fs.writeFile(path.join(cloud, "metadata", "touch.dat"), "same", "utf8");
    const baselineTime = new Date("2026-04-27T00:00:00.000Z");
    const changedTime = new Date("2026-04-28T00:00:00.000Z");
    await fs.utimes(path.join(local, "metadata", "touch.dat"), baselineTime, baselineTime);
    await fs.utimes(path.join(cloud, "metadata", "touch.dat"), baselineTime, baselineTime);
    const stat = await fs.stat(path.join(local, "metadata", "touch.dat"));
    await fs.utimes(path.join(local, "metadata", "touch.dat"), changedTime, changedTime);

    const settings = {
      ...DEFAULT_SETTINGS,
      localPath: local,
      cloudPath: cloud,
      excludedFolders: [],
      ignoreMtimeForFiles: ["metadata/touch.dat"]
    };
    const state: SyncState = {
      version: 1,
      localPath: local,
      cloudPath: cloud,
      baseline: {
        createdAt: new Date().toISOString(),
        rootPath: local,
        files: {
          "metadata/touch.dat": { relativePath: "metadata/touch.dat", size: stat.size, mtimeMs: stat.mtimeMs }
        }
      }
    };

    expect(detectUnsyncedChangesBeforeClose(settings, state).hasChanges).toBe(false);
  });
});
