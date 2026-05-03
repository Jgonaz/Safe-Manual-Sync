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
    const confirmationWord = this.plan.strongConfirmationWord ?? "CONFIRMAR";
    contentEl.createEl("h2", { text: this.t("strongConfirmTitle") });
    contentEl.createEl("p", {
      text: this.t(this.plan.overwritesTargetChanges ? "strongConfirmOverwriteBody" : "strongConfirmBody", { target: this.plan.targetLabel })
    });
    contentEl.createEl("p", {
      text: this.t("strongConfirmTypeInstruction", { word: confirmationWord })
    });
    let typedConfirmation = "";
    let continueButton: ButtonComponent | undefined;
    new Setting(contentEl).setName(this.t("confirmation")).addText((text) =>
      text.onChange((value) => {
        typedConfirmation = value.trim();
        continueButton?.setDisabled(typedConfirmation !== confirmationWord);
      })
    );
    new Setting(contentEl)
      .addButton((button: ButtonComponent) => button.setButtonText(this.t("cancel")).onClick(() => this.finish(false)))
      .addButton((button: ButtonComponent) =>
        (continueButton = button
          .setButtonText(this.t("continue"))
          .setCta()
          .setDisabled(true)
          .onClick(() => this.finish(typedConfirmation === confirmationWord)))
      );
  }

  private finish(confirmed: boolean): void {
    this.close();
    this.onResult(confirmed);
  }
}
