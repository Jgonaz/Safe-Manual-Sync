import { Modal, setIcon } from "obsidian";
import type { App } from "obsidian";
import type { Translate } from "../i18n";
import type { SyncDirection } from "../planner/sync-plan-types";

export type SyncActionSelection = SyncDirection | "reconcile";

export class SyncActionModal extends Modal {
  constructor(app: App, private readonly t: Translate, private readonly showReconcile: boolean, private readonly onSelect: (action: SyncActionSelection) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("safe-manual-sync-modal-container");
    contentEl.addClass("safe-manual-sync-action-modal");
    contentEl.createEl("h2", { text: this.t("syncActionTitle") });
    contentEl.createEl("p", { text: this.t("syncActionDescription") });

    const actions = contentEl.createDiv({ cls: "safe-manual-sync-actions" });

    this.addAction(actions, "arrow-down-to-line", this.t("syncActionDownloadTitle"), this.t("syncActionDownloadDescription"), "download");
    this.addAction(actions, "arrow-up-to-line", this.t("syncActionUploadTitle"), this.t("syncActionUploadDescription"), "upload");
    if (this.showReconcile) this.addAction(actions, "git-merge", this.t("syncActionReconcileTitle"), this.t("syncActionReconcileDescription"), "reconcile");
  }

  private addAction(container: HTMLElement, icon: string, title: string, description: string, action: SyncActionSelection): void {
    const button = container.createEl("button", { cls: "safe-manual-sync-action-button" });
    button.type = "button";

    const iconWrap = button.createSpan({ cls: "safe-manual-sync-action-icon" });
    const iconEl = iconWrap.createSpan();
    setIcon(iconEl, icon);

    button.createSpan({ cls: "safe-manual-sync-action-title", text: title });
    button.createSpan({ cls: "safe-manual-sync-action-description", text: description });

    button.addEventListener("click", () => {
      this.close();
      this.onSelect(action);
    });
  }
}
