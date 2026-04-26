import { ButtonComponent, Modal, Setting } from "obsidian";
import type { App } from "obsidian";
import type { SyncPlan } from "../planner/sync-plan-types";

export class PlanModal extends Modal {
  constructor(app: App, private readonly plan: SyncPlan, private readonly onResult: (accepted: boolean) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "Plan de sincronización" });
    contentEl.createEl("p", { text: `${this.plan.direction}: ${this.plan.sourcePath} -> ${this.plan.targetPath}` });
    contentEl.createEl("p", { text: `Decisión: ${this.plan.decision}` });
    contentEl.createEl("p", { text: `Destructivo: ${this.plan.destructive ? "sí" : "no"}` });
    addCounts(contentEl, "Local", this.plan.localChanges);
    addCounts(contentEl, "iCloud", this.plan.cloudChanges);
    if (this.plan.reasons.length > 0) addList(contentEl, "Motivos", this.plan.reasons);
    if (this.plan.affectedFiles.length > 0) addList(contentEl, "Archivos afectados (primeros 50)", this.plan.affectedFiles.slice(0, 50));

    new Setting(contentEl)
      .addButton((button: ButtonComponent) => button.setButtonText("Cerrar").onClick(() => this.finish(false)))
      .addButton((button: ButtonComponent) => {
        button.setButtonText(this.plan.decision === "allowed" ? "Ejecutar" : "Aceptar");
        if (this.plan.decision === "allowed") button.setCta();
        button.onClick(() => this.finish(this.plan.decision === "allowed"));
      });
  }

  private finish(accepted: boolean): void {
    this.close();
    this.onResult(accepted);
  }
}

function addCounts(container: HTMLElement, title: string, changes: { added: string[]; modified: string[]; deleted: string[] }): void {
  container.createEl("h3", { text: title });
  container.createEl("p", { text: `Añadidos: ${changes.added.length} | Modificados: ${changes.modified.length} | Eliminados: ${changes.deleted.length}` });
}

function addList(container: HTMLElement, title: string, items: string[]): void {
  container.createEl("h3", { text: title });
  const ul = container.createEl("ul");
  for (const item of items) ul.createEl("li", { text: item });
}
