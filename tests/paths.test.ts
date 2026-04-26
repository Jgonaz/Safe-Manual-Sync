import { describe, expect, it } from "vitest";
import { isPathInside, normalizeRelativePath } from "../src/utils/paths";

describe("path helpers", () => {
  it("normalizes relative paths to slash separators", () => {
    expect(normalizeRelativePath("Folder\\Note.md")).toBe("Folder/Note.md");
  });

  it("detects nested paths case-insensitively", () => {
    expect(isPathInside("C:\\Obsidian", "c:\\obsidian\\Vault")).toBe(true);
  });
});
