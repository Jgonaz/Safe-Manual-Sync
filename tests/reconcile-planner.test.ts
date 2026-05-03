import { describe, expect, it } from "vitest";
import { DiffEngine } from "../src/diff/diff-engine";
import { ReconcilePlanner } from "../src/reconcile/reconcile-planner";
import { snapshot } from "./helpers";

const paths = { localPath: "C:\\Obsidian\\Vault", cloudPath: "C:\\Users\\jgona\\iCloudDrive\\Obsidian\\Vault" };

describe("ReconcilePlanner", () => {
  it("allows copying non-overlapping changes in both directions", () => {
    const baseline = snapshot({
      "local.md": { size: 1, mtimeMs: 1000 },
      "cloud.md": { size: 1, mtimeMs: 1000 }
    });
    const local = snapshot({
      "local.md": { size: 2, mtimeMs: 4000 },
      "cloud.md": { size: 1, mtimeMs: 1000 }
    });
    const cloud = snapshot({
      "local.md": { size: 1, mtimeMs: 1000 },
      "cloud.md": { size: 2, mtimeMs: 4000 }
    });

    const plan = new ReconcilePlanner().createPlan({ hasBaseline: true, diff: buildDiff(baseline, local, cloud), ...paths });

    expect(plan.decision).toBe("allowed");
    expect(plan.localToCloud.map((job) => job.relativePath)).toEqual(["local.md"]);
    expect(plan.cloudToLocal.map((job) => job.relativePath)).toEqual(["cloud.md"]);
    expect(plan.overwriteCloud).toEqual(["local.md"]);
    expect(plan.overwriteLocal).toEqual(["cloud.md"]);
  });

  it("blocks when the same file changed on both sides", () => {
    const baseline = snapshot({ "note.md": { size: 1, mtimeMs: 1000 } });
    const local = snapshot({ "note.md": { size: 2, mtimeMs: 4000 } });
    const cloud = snapshot({ "note.md": { size: 3, mtimeMs: 4000 } });

    const plan = new ReconcilePlanner().createPlan({ hasBaseline: true, diff: buildDiff(baseline, local, cloud), ...paths });

    expect(plan.decision).toBe("blocked");
    expect(plan.conflictFiles).toEqual(["note.md"]);
  });

  it("allows .obsidian conflicts and gives priority to the local Windows copy", () => {
    const baseline = snapshot({
      ".obsidian/plugins/example/data.json": { size: 1, mtimeMs: 1000 },
      "local.md": { size: 1, mtimeMs: 1000 },
      "cloud.md": { size: 1, mtimeMs: 1000 }
    });
    const local = snapshot({
      ".obsidian/plugins/example/data.json": { size: 2, mtimeMs: 4000 },
      "local.md": { size: 2, mtimeMs: 4000 },
      "cloud.md": { size: 1, mtimeMs: 1000 }
    });
    const cloud = snapshot({
      ".obsidian/plugins/example/data.json": { size: 3, mtimeMs: 4000 },
      "local.md": { size: 1, mtimeMs: 1000 },
      "cloud.md": { size: 2, mtimeMs: 4000 }
    });

    const plan = new ReconcilePlanner().createPlan({ hasBaseline: true, diff: buildDiff(baseline, local, cloud), ...paths });

    expect(plan.decision).toBe("allowed");
    expect(plan.conflictFiles).toEqual([]);
    expect(plan.configConflictFiles).toEqual([".obsidian/plugins/example/data.json"]);
    expect(plan.localToCloud.map((job) => job.relativePath)).toEqual([".obsidian/plugins/example/data.json", "local.md"]);
    expect(plan.cloudToLocal.map((job) => job.relativePath)).toEqual(["cloud.md"]);
    expect(plan.overwriteLocal).toEqual(["cloud.md"]);
    expect(plan.overwriteCloud).toEqual([".obsidian/plugins/example/data.json", "local.md"]);
  });

  it("blocks when either side deleted files", () => {
    const baseline = snapshot({ "note.md": { size: 1, mtimeMs: 1000 }, "ios.md": { size: 1, mtimeMs: 1000 } });
    const local = snapshot({ "ios.md": { size: 1, mtimeMs: 1000 } });
    const cloud = snapshot({ "note.md": { size: 1, mtimeMs: 1000 }, "ios.md": { size: 2, mtimeMs: 4000 } });

    const plan = new ReconcilePlanner().createPlan({ hasBaseline: true, diff: buildDiff(baseline, local, cloud), ...paths });

    expect(plan.decision).toBe("blocked");
    expect(plan.deletedFiles).toEqual(["note.md"]);
  });

  it("blocks one-sided additions during a two-sided merge because they can be stale-baseline deletions", () => {
    const baseline = snapshot({ "edited.md": { size: 1, mtimeMs: 1000 } });
    const local = snapshot({ "edited.md": { size: 2, mtimeMs: 4000 } });
    const cloud = snapshot({
      "edited.md": { size: 1, mtimeMs: 1000 },
      "deleted-before-baseline.md": { size: 1, mtimeMs: 1000 }
    });

    const plan = new ReconcilePlanner().createPlan({ hasBaseline: true, diff: buildDiff(baseline, local, cloud), ...paths });

    expect(plan.decision).toBe("blocked");
    expect(plan.cloudToLocal).toEqual([]);
    expect(plan.reasons).toContain("Hay archivos añadidos en un lado mientras el otro lado también cambió. Puede ser un alta real o un borrado no registrado en el baseline.");
  });
});

function buildDiff(baseline: ReturnType<typeof snapshot>, local: ReturnType<typeof snapshot>, cloud: ReturnType<typeof snapshot>) {
  return new DiffEngine().compareBoth(baseline, local, cloud, 2000);
}
