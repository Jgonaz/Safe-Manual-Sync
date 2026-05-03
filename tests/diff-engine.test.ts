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

  it("can ignore mtime-only changes for configured file patterns", () => {
    const baseline = snapshot({ ".obsidian/workspace.json": { size: 1, mtimeMs: 1000 } });
    const current = snapshot({ ".obsidian/workspace.json": { size: 1, mtimeMs: 20000 } });

    const diff = new DiffEngine().compareSnapshot(baseline, current, 2000, {
      ignoreMtimeForFiles: [".obsidian/workspace*.json"]
    });

    expect(diff.hasChanges).toBe(false);
  });

  it("still detects size changes for mtime-lenient file patterns", () => {
    const baseline = snapshot({ ".obsidian/workspace.json": { size: 1, mtimeMs: 1000 } });
    const current = snapshot({ ".obsidian/workspace.json": { size: 2, mtimeMs: 20000 } });

    const diff = new DiffEngine().compareSnapshot(baseline, current, 2000, {
      ignoreMtimeForFiles: [".obsidian/workspace*.json"]
    });

    expect(diff.modified).toEqual([".obsidian/workspace.json"]);
  });

  it("does not treat equivalent mtime-lenient files missing from an old baseline as changes", () => {
    const baseline = snapshot({ "note.md": { size: 1, mtimeMs: 1000 } });
    const local = snapshot({
      "note.md": { size: 1, mtimeMs: 1000 },
      ".obsidian/workspace.json": { size: 2, mtimeMs: 1000 }
    });
    const cloud = snapshot({
      "note.md": { size: 1, mtimeMs: 1000 },
      ".obsidian/workspace.json": { size: 2, mtimeMs: 20000 }
    });

    const diff = new DiffEngine().compareBoth(baseline, local, cloud, 2000, {
      ignoreMtimeForFiles: [".obsidian/workspace*.json"]
    });

    expect(diff.local.hasChanges).toBe(false);
    expect(diff.cloud.hasChanges).toBe(false);
  });

  it("blocks old-baseline lenient additions when local and cloud sizes differ", () => {
    const baseline = snapshot({ "note.md": { size: 1, mtimeMs: 1000 } });
    const local = snapshot({
      "note.md": { size: 1, mtimeMs: 1000 },
      ".obsidian/workspace.json": { size: 2, mtimeMs: 1000 }
    });
    const cloud = snapshot({
      "note.md": { size: 1, mtimeMs: 1000 },
      ".obsidian/workspace.json": { size: 3, mtimeMs: 20000 }
    });

    const diff = new DiffEngine().compareBoth(baseline, local, cloud, 2000, {
      ignoreMtimeForFiles: [".obsidian/workspace*.json"]
    });

    expect(diff.local.added).toEqual([".obsidian/workspace.json"]);
    expect(diff.cloud.added).toEqual([".obsidian/workspace.json"]);
  });

  it("can ignore mtime when checking baseline initialization without strict hash", () => {
    const local = snapshot({ "a.md": { size: 1, mtimeMs: 1000 } });
    const cloud = snapshot({ "a.md": { size: 1, mtimeMs: 10000 } });

    expect(new DiffEngine().areEquivalentForBaselineInitialization(local, cloud, false, 2000)).toBe(true);
  });

  it("creates a baseline that accepts local and cloud mtimes after non-strict initialization", () => {
    const engine = new DiffEngine();
    const local = snapshot({ "a.md": { size: 1, mtimeMs: 1000 } });
    const cloud = snapshot({ "a.md": { size: 1, mtimeMs: 10000 } });
    const baseline = engine.createBaselineFromEquivalentSnapshots(local, cloud, false);

    expect(engine.compareBoth(baseline, local, cloud, 2000).local.hasChanges).toBe(false);
    expect(engine.compareBoth(baseline, local, cloud, 2000).cloud.hasChanges).toBe(false);
  });

  it("still detects later same-size changes with a new mtime outside accepted baseline mtimes", () => {
    const engine = new DiffEngine();
    const local = snapshot({ "a.md": { size: 1, mtimeMs: 1000 } });
    const cloud = snapshot({ "a.md": { size: 1, mtimeMs: 10000 } });
    const changed = snapshot({ "a.md": { size: 1, mtimeMs: 20000 } });
    const baseline = engine.createBaselineFromEquivalentSnapshots(local, cloud, false);

    expect(engine.compareSnapshot(baseline, changed, 2000).modified).toEqual(["a.md"]);
  });

  it("does not keep identical two-sided modifications as conflicts after one side was copied over the other", () => {
    const baseline = snapshot({ "a.md": { size: 1, mtimeMs: 1000 } });
    const local = snapshot({ "a.md": { size: 2, mtimeMs: 4000 } });
    const cloud = snapshot({ "a.md": { size: 2, mtimeMs: 4000 } });

    const diff = new DiffEngine().compareBoth(baseline, local, cloud, 2000);

    expect(diff.local.hasChanges).toBe(false);
    expect(diff.cloud.hasChanges).toBe(false);
  });

  it("uses strict equivalence for baseline initialization with strict hash", () => {
    const local = snapshot({ "a.md": { size: 1, mtimeMs: 1000, hash: "left" } });
    const cloud = snapshot({ "a.md": { size: 1, mtimeMs: 1000, hash: "right" } });

    expect(new DiffEngine().areEquivalentForBaselineInitialization(local, cloud, true, 2000)).toBe(false);
  });

  it("allows strict baseline initialization when hashes match and mtimes differ", () => {
    const local = snapshot({ "a.md": { size: 1, mtimeMs: 1000, hash: "same" } });
    const cloud = snapshot({ "a.md": { size: 1, mtimeMs: 10000, hash: "same" } });

    expect(new DiffEngine().areEquivalentForBaselineInitialization(local, cloud, true, 2000)).toBe(true);
  });
});
