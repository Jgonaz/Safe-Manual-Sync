import { Modal } from "obsidian";
import type { App } from "obsidian";
import type { Logger } from "./logger";

export class LogModal extends Modal {
  constructor(app: App, private readonly logger: Logger) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "Safe Manual Sync logs" });
    const pre = contentEl.createEl("pre");
    pre.setText(this.logger.renderText() || "No hay logs en esta sesión.");
    pre.style.whiteSpace = "pre-wrap";
    pre.style.maxHeight = "70vh";
    pre.style.overflow = "auto";
  }
}
