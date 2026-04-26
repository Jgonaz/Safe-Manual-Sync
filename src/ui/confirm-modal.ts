import { ButtonComponent, Modal, Setting, TextComponent } from "obsidian";
import type { App } from "obsidian";
import type { SyncPlan } from "../planner/sync-plan-types";

export class StrongConfirmModal extends Modal {
  private value = "";

  constructor(app: App, private readonly plan: SyncPlan, private readonly onResult: (confirmed: boolean) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    const required = this.plan.strongConfirmationWord ?? "";
    contentEl.empty();
    contentEl.createEl("h2", { text: "Confirmación destructiva" });
    contentEl.createEl("p", {
      text: `Esta operación puede borrar archivos en ${this.plan.targetLabel} porque usa robocopy /MIR. Escribe ${required} para continuar.`
    });
    new Setting(contentEl).setName("Confirmación").addText((text: TextComponent) => {
      text.onChange((value) => {
        this.value = value.trim();
      });
    });
    new Setting(contentEl)
      .addButton((button: ButtonComponent) => button.setButtonText("Cancelar").onClick(() => this.finish(false)))
      .addButton((button: ButtonComponent) =>
        button
          .setButtonText("Continuar")
          .setCta()
          .onClick(() => this.finish(this.value === required))
      );
  }

  private finish(confirmed: boolean): void {
    this.close();
    this.onResult(confirmed);
  }
}
