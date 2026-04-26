import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import { describe, expect, it } from "vitest";
import { isPathInside, normalizeRelativePath, validateSyncPaths } from "../src/utils/paths";

describe("path helpers", () => {
  it("normalizes relative paths to slash separators", () => {
    expect(normalizeRelativePath("Folder\\Note.md")).toBe("Folder/Note.md");
  });

  it("detects nested paths case-insensitively", () => {
    expect(isPathInside("C:\\Obsidian", "c:\\obsidian\\Vault")).toBe(true);
  });

  it("blocks selecting .obsidian instead of the vault root", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "safe-manual-sync-"));
    const local = path.join(root, "LocalVault");
    const cloud = path.join(root, "CloudVault");
    await fs.mkdir(path.join(local, ".obsidian"), { recursive: true });
    await fs.mkdir(path.join(cloud, ".obsidian"), { recursive: true });

    const result = await validateSyncPaths(local, path.join(cloud, ".obsidian"));
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toContain("Selecciona la carpeta raíz del vault");
  });
});
