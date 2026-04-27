import { describe, expect, it } from "vitest";
import { shouldIgnoreRelativePath } from "../src/snapshot/ignore-rules";

describe("ignore rules", () => {
  it("matches exact file rules and wildcard file rules", () => {
    expect(shouldIgnoreRelativePath(".obsidian/workspace.json", [".obsidian/workspace*.json"], [])).toBe(true);
    expect(shouldIgnoreRelativePath(".obsidian/workspace-desktop.json", [".obsidian/workspace*.json"], [])).toBe(true);
    expect(shouldIgnoreRelativePath("notes/workspace.md", [".obsidian/workspace*.json"], [])).toBe(false);
  });

  it("ignores the whole .obsidian folder when configured", () => {
    expect(shouldIgnoreRelativePath(".obsidian/types.json", [], [".obsidian"])).toBe(true);
    expect(shouldIgnoreRelativePath(".obsidian/plugins/example/data.json", [], [".obsidian"])).toBe(true);
    expect(shouldIgnoreRelativePath("notes/.obsidian.md", [], [".obsidian"])).toBe(false);
  });
});
