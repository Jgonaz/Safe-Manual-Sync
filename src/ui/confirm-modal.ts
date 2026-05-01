import { ButtonComponent, Modal, Setting } from "obsidian";
import type { App } from "obsidian";
import type { Translate } from "../i18n";
import type { SyncPlan } from "../planner/sync-plan-types";

export class StrongConfirmModal extends Modal {
  constructor(app: App, private readonly plan: SyncPlan, private readonly t: Translate, private readonly onResult: (confirmed: boolean) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: this.t("strongConfirmTitle") });
    contentEl.createEl("p", {
      text: this.t("strongConfirmBody", { target: this.plan.targetLabel })
    });
    new Setting(contentEl)
      .addButton((button: ButtonComponent) => button.setButtonText(this.t("cancel")).onClick(() => this.finish(false)))
      .addButton((button: ButtonComponent) =>
        button
          .setButtonText(this.t("continue"))
          .setCta()
          .onClick(() => this.finish(true))
      );
  }

  private finish(confirmed: boolean): void {
    this.close();
    this.onResult(confirmed);
  }
}
