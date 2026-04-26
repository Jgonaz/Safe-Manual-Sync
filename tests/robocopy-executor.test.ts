import { describe, expect, it } from "vitest";
import { buildExcludeArgs } from "../src/robocopy/robocopy-executor";

describe("RobocopyExecutor", () => {
  it("uses robocopy-compatible exclude patterns", () => {
    expect(
      buildExcludeArgs({
        excludedFiles: [".obsidian/app.json", ".obsidian/workspace*.json"],
        excludedFolders: [".obsidian/plugins/safe-manual-sync", "node_modules"]
      })
    ).toEqual(["/XF", "app.json", "workspace*.json", "/XD", "safe-manual-sync", "node_modules"]);
  });
});
