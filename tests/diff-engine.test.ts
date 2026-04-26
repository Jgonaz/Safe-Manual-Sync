import { describe, expect, it } from "vitest";
import { DiffEngine } from "../src/diff/diff-engine";
import { snapshot } from "./helpers";

describe("DiffEngine", () => {
  it("classifies added, modified, deleted and unchanged files", () => {
    const baseline = snapshot({
      "a.md": { size: 1, mtimeMs: 1000 },
      "b.md": { size: 1, mtimeMs: 1000 },
      "c.md": { size: 1, mtimeMs: 1000 }
    });
    const current = snapshot({
      "a.md": { size: 1, mtimeMs: 1000 },
      "b.md": { size: 2, mtimeMs: 1000 },
      "d.md": { size: 1, mtimeMs: 1000 }
    });

    const diff = new DiffEngine().compareSnapshot(baseline, current, 2000);
    expect(diff.unchanged).toEqual(["a.md"]);
    expect(diff.modified).toEqual(["b.md"]);
    expect(diff.deleted).toEqual(["c.md"]);
    expect(diff.added).toEqual(["d.md"]);
    expect(diff.hasChanges).toBe(true);
  });

  it("honors mtime tolerance", () => {
    const baseline = snapshot({ "a.md": { size: 1, mtimeMs: 1000 } });
    const current = snapshot({ "a.md": { size: 1, mtimeMs: 2500 } });
    expect(new DiffEngine().compareSnapshot(baseline, current, 2000).hasChanges).toBe(false);
  });
});
