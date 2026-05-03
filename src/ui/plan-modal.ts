import { Modal } from "obsidian";
import type { App } from "obsidian";
import type { Translate } from "../i18n";
import type { SyncDirection, SyncPlan } from "../planner/sync-plan-types";
import { summarizeListedFiles } from "./file-list";

export type PlanModalResult = "cancel" | "execute" | SyncDirection;

export class PlanModal extends Modal {
  constructor(app: App, private readonly plan: SyncPlan, private readonly t: Translate, private readonly onResult: (result: PlanModalResult) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("safe-manual-sync-modal-container");
    contentEl.addClass("safe-manual-sync-plan-modal");
    contentEl.createEl("h2", { text: this.t("planModalTitle") });
    const warning = contentEl.createDiv({ cls: "safe-manual-sync-plan-warning" });
    warning.setText(this.t("planDirectionWarning"));

    const details = contentEl.createDiv({ cls: "safe-manual-sync-plan-details" });
    addDetail(details, this.t("planSource"), this.plan.sourcePath);
    addDetail(details, this.t("planTarget"), this.plan.targetPath);
    addDetail(details, this.t("decision"), this.plan.decision);
    addDetail(details, this.t("destructive"), this.plan.destructive ? this.t("yes") : this.t("no"));

    addCounts(contentEl, this.t("local"), this.plan.localChanges, this.t);
    addCounts(contentEl, this.t("cloud"), this.plan.cloudChanges, this.t);
    if (this.plan.reasons.length > 0) addList(contentEl, this.t("reasons"), this.plan.reasons);
    if (this.plan.conflictFiles.length > 0) addList(contentEl, this.t("reconcileConflictFiles"), summarizeListedFiles(this.plan.conflictFiles, this.t).slice(0, 50));
    addAffectedFiles(contentEl, this.plan.sourceChanges, this.t);
    if (this.plan.overwritesTargetChanges) addAffectedFiles(contentEl, this.plan.targetChanges, this.t, this.t("overwrittenTargetFiles"));

    const footer = contentEl.createDiv({ cls: "safe-manual-sync-modal-footer" });
    const closeButton = footer.createEl("button", { text: this.t("close") });
    closeButton.type = "button";
    closeButton.addEventListener("click", () => this.finish("cancel"));
    if (this.plan.decision !== "allowed") {
      if (this.plan.canForceOverwriteTargetChanges) {
        const downloadButton = footer.createEl("button", { text: this.t("useCloudForConflicts") });
        downloadButton.type = "button";
        downloadButton.addEventListener("click", () => this.finish("download"));

        const uploadButton = footer.createEl("button", { text: this.t("useLocalForConflicts") });
        uploadButton.type = "button";
        uploadButton.addClass("mod-warning");
        uploadButton.addEventListener("click", () => this.finish("upload"));
      }
      return;
    }

    const mainButton = footer.createEl("button", { text: this.getExecuteLabel() });
    mainButton.type = "button";
    mainButton.addClass("mod-cta");
    mainButton.addEventListener("click", () => this.finish("execute"));
  }

  private finish(result: PlanModalResult): void {
    this.close();
    this.onResult(result);
  }

  private getExecuteLabel(): string {
    return this.plan.direction === "download" ? this.t("executeDownload") : this.t("executeUpload");
  }
}

function addDetail(container: HTMLElement, label: string, value: string): void {
  const row = container.createDiv({ cls: "safe-manual-sync-plan-detail" });
  row.createSpan({ cls: "safe-manual-sync-plan-detail-label", text: label });
  row.createSpan({ cls: "safe-manual-sync-plan-detail-value", text: value });
}

function addCounts(container: HTMLElement, title: string, changes: { added: string[]; modified: string[]; deleted: string[] }, t: Translate): void {
  const section = container.createDiv({ cls: "safe-manual-sync-plan-section" });
  section.createEl("h3", { text: title });
  section.createEl("p", { text: t("counts", { added: changes.added.length, modified: changes.modified.length, deleted: changes.deleted.length }) });
}

function addList(container: HTMLElement, title: string, items: string[]): void {
  const section = container.createDiv({ cls: "safe-manual-sync-plan-section" });
  section.createEl("h3", { text: title });
  const ul = section.createEl("ul");
  for (const item of items) ul.createEl("li", { text: item });
}

function addAffectedFiles(container: HTMLElement, changes: { added: string[]; modified: string[]; deleted: string[] }, t: Translate, title?: string): void {
  const groups = [
    { title: t("addedFiles"), files: changes.added },
    { title: t("modifiedFiles"), files: changes.modified },
    { title: t("deletedFiles"), files: changes.deleted }
  ];
  if (!groups.some((group) => group.files.length > 0)) return;

  const section = container.createDiv({ cls: "safe-manual-sync-plan-section" });
  section.createEl("h3", { text: title ?? t("affectedFiles") });
  for (const group of groups) {
    if (group.files.length === 0) continue;
    section.createEl("h4", { text: group.title });
    const ul = section.createEl("ul");
    for (const item of summarizeListedFiles(group.files, t).slice(0, 50)) ul.createEl("li", { text: item });
  }
}
