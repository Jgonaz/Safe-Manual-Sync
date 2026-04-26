import { ButtonComponent, Modal, Setting, TextComponent } from "obsidian";
import type { App } from "obsidian";
import type { Translate } from "../i18n";
import type { SyncPlan } from "../planner/sync-plan-types";

export class StrongConfirmModal extends Modal {
  private value = "";

  constructor(app: App, private readonly plan: SyncPlan, private readonly t: Translate, private readonly onResult: (confirmed: boolean) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    const required = this.plan.strongConfirmationWord ?? "";
    contentEl.empty();
    contentEl.createEl("h2", { text: this.t("strongConfirmTitle") });
    contentEl.createEl("p", {
      text: this.t("strongConfirmBody", { target: this.plan.targetLabel, word: required })
    });
    new Setting(contentEl).setName(this.t("confirmation")).addText((text: TextComponent) => {
      text.onChange((value) => {
        this.value = value.trim();
      });
    });
    new Setting(contentEl)
      .addButton((button: ButtonComponent) => button.setButtonText(this.t("cancel")).onClick(() => this.finish(false)))
      .addButton((button: ButtonComponent) =>
        button
          .setButtonText(this.t("continue"))
          .setCta()
          .onClick(() => this.finish(this.value === required))
      );
  }

  private finish(confirmed: boolean): void {
    this.close();
    this.onResult(confirmed);
  }
}
