import { describe, expect, it } from "vitest";
import { DiffEngine } from "../src/diff/diff-engine";
import { SyncPlanner } from "../src/planner/sync-planner";
import { snapshot } from "./helpers";

const paths = { localPath: "C:\\Obsidian\\Vault", cloudPath: "C:\\Users\\jgona\\iCloudDrive\\Obsidian\\Vault" };

describe("SyncPlanner", () => {
  it("blocks without baseline", () => {
    const planner = new SyncPlanner();
    expect(planner.createPlan({ direction: "upload", hasBaseline: false, ...paths }).decision).toBe("blocked");
    expect(planner.createPlan({ direction: "download", hasBaseline: false, ...paths }).decision).toBe("blocked");
  });

  it("returns noop when nothing changed", () => {
    const diff = buildDiff(base(), base(), base());
    expect(new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff, ...paths }).decision).toBe("noop");
  });

  it("allows upload only when local changed", () => {
    const diff = buildDiff(base(), changed(), base());
    expect(new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff, ...paths }).decision).toBe("allowed");
    expect(new SyncPlanner().createPlan({ direction: "download", hasBaseline: true, diff, ...paths }).decision).toBe("blocked");
  });

  it("allows download only when cloud changed", () => {
    const diff = buildDiff(base(), base(), changed());
    expect(new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff, ...paths }).decision).toBe("blocked");
    expect(new SyncPlanner().createPlan({ direction: "download", hasBaseline: true, diff, ...paths }).decision).toBe("allowed");
  });

  it("blocks both sides changed by default but marks the plan as force-overwritable", () => {
    const diff = buildDiff(base(), changed(), snapshot({ "a.md": { size: 3, mtimeMs: 3000 } }));
    const upload = new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff, ...paths });
    const download = new SyncPlanner().createPlan({ direction: "download", hasBaseline: true, diff, ...paths });

    expect(upload.decision).toBe("blocked");
    expect(upload.canForceOverwriteTargetChanges).toBe(true);
    expect(download.decision).toBe("blocked");
    expect(download.canForceOverwriteTargetChanges).toBe(true);
  });

  it("offers directional overwrite when both sides changed different files", () => {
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

    const plan = new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff: buildDiff(baseline, local, cloud), ...paths });

    expect(plan.decision).toBe("blocked");
    expect(plan.conflictFiles).toEqual([]);
    expect(plan.canForceOverwriteTargetChanges).toBe(true);
  });

  it("marks source deletes as destructive", () => {
    const diff = buildDiff(base(), snapshot({}), base());
    const plan = new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff, ...paths });
    expect(plan.decision).toBe("allowed");
    expect(plan.destructive).toBe(true);
    expect(plan.requiresStrongConfirmation).toBe(true);
  });

  it("allows upload when local modified one file and deleted another known baseline file", () => {
    const baseline = snapshot({
      "edited.md": { size: 1, mtimeMs: 1000 },
      "deleted.md": { size: 1, mtimeMs: 1000 }
    });
    const local = snapshot({
      "edited.md": { size: 2, mtimeMs: 4000 }
    });
    const cloud = baseline;

    const diff = buildDiff(baseline, local, cloud);
    const upload = new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff, ...paths });
    const download = new SyncPlanner().createPlan({ direction: "download", hasBaseline: true, diff, ...paths });

    expect(upload.decision).toBe("allowed");
    expect(upload.sourceChanges.modified).toEqual(["edited.md"]);
    expect(upload.sourceChanges.deleted).toEqual(["deleted.md"]);
    expect(upload.requiresStrongConfirmation).toBe(true);
    expect(download.decision).toBe("blocked");
  });

  it("does not require the destructive warning when only .obsidian files were deleted", () => {
    const baseline = snapshot({
      ".obsidian/plugins/example/data.json": { size: 1, mtimeMs: 1000 }
    });
    const diff = buildDiff(baseline, snapshot({}), baseline);

    const plan = new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff, ...paths });

    expect(plan.decision).toBe("allowed");
    expect(plan.destructive).toBe(true);
    expect(plan.requiresStrongConfirmation).toBe(false);
  });

  it("requires the destructive warning when a plan deletes .obsidian files and normal files", () => {
    const baseline = snapshot({
      ".obsidian/plugins/example/data.json": { size: 1, mtimeMs: 1000 },
      "note.md": { size: 1, mtimeMs: 1000 }
    });
    const diff = buildDiff(baseline, snapshot({}), baseline);

    const plan = new SyncPlanner().createPlan({ direction: "upload", hasBaseline: true, diff, ...paths });

    expect(plan.decision).toBe("allowed");
    expect(plan.destructive).toBe(true);
    expect(plan.requiresStrongConfirmation).toBe(true);
  });
});

function base() {
  return snapshot({ "a.md": { size: 1, mtimeMs: 1000 } });
}

function changed() {
  return snapshot({ "a.md": { size: 2, mtimeMs: 3000 } });
}

function buildDiff(baseline: ReturnType<typeof snapshot>, local: ReturnType<typeof snapshot>, cloud: ReturnType<typeof snapshot>) {
  return new DiffEngine().compareBoth(baseline, local, cloud, 2000);
}
