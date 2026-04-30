import { Modal } from "obsidian";
import type { App } from "obsidian";
import type { Translate } from "../i18n";
import type { ReconcilePlan } from "../reconcile/reconcile-plan-types";
import { summarizeListedFiles } from "./file-list";

export class ReconcileModal extends Modal {
  constructor(app: App, private readonly plan: ReconcilePlan, private readonly t: Translate, private readonly onResult: (accepted: boolean) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("safe-manual-sync-modal-container");
    contentEl.addClass("safe-manual-sync-plan-modal");
    contentEl.createEl("h2", { text: this.plan.decision === "allowed" ? this.t("reconcileModalTitle") : this.t("reconcileBlockedTitle") });
    const warning = contentEl.createDiv({ cls: "safe-manual-sync-plan-warning" });
    warning.setText(this.plan.decision === "allowed" ? this.t("reconcileWarning") : this.t("reconcileBlockedWarning"));

    const details = contentEl.createDiv({ cls: "safe-manual-sync-plan-details" });
    addDetail(details, this.t("decision"), this.plan.decision);
    addDetail(details, this.t("reconcileLocalToCloud"), String(this.plan.localToCloud.length));
    addDetail(details, this.t("reconcileCloudToLocal"), String(this.plan.cloudToLocal.length));

    addCounts(contentEl, this.t("local"), this.plan.localChanges, this.t);
    addCounts(contentEl, this.t("cloud"), this.plan.cloudChanges, this.t);
    if (this.plan.reasons.length > 0) addList(contentEl, this.t("reasons"), this.plan.reasons);
    if (this.plan.localToCloud.length > 0) addList(contentEl, this.t("reconcileLocalToCloudFiles"), summarizeListedFiles(this.plan.localToCloud.map((job) => job.relativePath), this.t).slice(0, 50));
    if (this.plan.cloudToLocal.length > 0) addList(contentEl, this.t("reconcileCloudToLocalFiles"), summarizeListedFiles(this.plan.cloudToLocal.map((job) => job.relativePath), this.t).slice(0, 50));
    if (this.plan.configConflictFiles.length > 0) addList(contentEl, this.t("reconcileConfigConflictFiles"), summarizeListedFiles(this.plan.configConflictFiles, this.t).slice(0, 50));
    if (this.plan.conflictFiles.length > 0) addList(contentEl, this.t("reconcileConflictFiles"), summarizeListedFiles(this.plan.conflictFiles, this.t).slice(0, 50));
    if (this.plan.deletedFiles.length > 0) addList(contentEl, this.t("reconcileDeletedFiles"), summarizeListedFiles(this.plan.deletedFiles, this.t).slice(0, 50));

    const footer = contentEl.createDiv({ cls: "safe-manual-sync-modal-footer" });
    const closeButton = footer.createEl("button", { text: this.t("close") });
    closeButton.type = "button";
    closeButton.addEventListener("click", () => this.finish(false));
    if (this.plan.decision !== "allowed") return;

    const mainButton = footer.createEl("button", { text: this.t("executeReconcile") });
    mainButton.type = "button";
    mainButton.addClass("mod-cta");
    mainButton.addEventListener("click", () => this.finish(true));
  }

  private finish(accepted: boolean): void {
    this.close();
    this.onResult(accepted);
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
