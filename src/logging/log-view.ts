import { Modal, Notice } from "obsidian";
import type { App } from "obsidian";
import type { Translate } from "../i18n";
import type { Logger } from "./logger";

export class LogModal extends Modal {
  constructor(app: App, private readonly logger: Logger, private readonly t: Translate) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("safe-manual-sync-modal-container");
    contentEl.addClass("safe-manual-sync-log-modal");
    contentEl.createEl("h2", { text: this.t("logsTitle") });
    const text = this.logger.renderText() || this.t("noLogs");
    const actions = contentEl.createDiv({ cls: "safe-manual-sync-modal-footer" });
    const copyButton = actions.createEl("button", { text: this.t("copyLogs") });
    copyButton.type = "button";
    copyButton.addEventListener("click", () => void this.copyLogs(text));
    const pre = contentEl.createEl("pre", { cls: "safe-manual-sync-log-output" });
    pre.setText(text);
  }

  private async copyLogs(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      new Notice(this.t("logsCopied"));
    } catch {
      new Notice(this.t("logsCopyFailed"));
    }
  }
}
