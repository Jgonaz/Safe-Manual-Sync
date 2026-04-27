import { Modal } from "obsidian";
import type { App } from "obsidian";
import type { Translate } from "../i18n";
import type { Logger } from "../logging/logger";
import type { SafeManualSyncSettings } from "../settings/settings";
import type { SyncState } from "../state/sync-state";
import { isWindows } from "../utils/platform";
import { detectUnsyncedChangesBeforeClose, type CloseChangeCheck } from "./close-change-detector";

interface CloseGuardInput {
  settings: SafeManualSyncSettings;
  state?: SyncState;
}

interface ElectronBrowserWindow {
  on(eventName: "close", listener: (event: { preventDefault(): void }) => void): void;
  off?(eventName: "close", listener: (event: { preventDefault(): void }) => void): void;
  removeListener?(eventName: "close", listener: (event: { preventDefault(): void }) => void): void;
  close(): void;
}

interface CloseElectronAccess {
  remote?: {
    getCurrentWindow?: () => ElectronBrowserWindow;
  };
}

export class CloseGuard {
  private readonly beforeUnloadHandler = (event: BeforeUnloadEvent): string | undefined => this.handleBeforeUnload(event);
  private readonly electronCloseHandler = (event: { preventDefault(): void }): void => this.handleElectronClose(event);
  private electronWindow?: ElectronBrowserWindow;
  private allowNextClose = false;
  private modalOpen = false;

  constructor(
    private readonly app: App,
    private readonly getInput: () => CloseGuardInput,
    private readonly logger: Logger,
    private readonly t: Translate
  ) {}

  start(): void {
    window.addEventListener("beforeunload", this.beforeUnloadHandler);
    const electron = this.getElectronAccess();
    this.electronWindow = electron?.remote?.getCurrentWindow?.();
    this.electronWindow?.on("close", this.electronCloseHandler);
  }

  stop(): void {
    window.removeEventListener("beforeunload", this.beforeUnloadHandler);
    this.electronWindow?.off?.("close", this.electronCloseHandler);
    this.electronWindow?.removeListener?.("close", this.electronCloseHandler);
  }

  private handleElectronClose(event: { preventDefault(): void }): void {
    if (this.allowNextClose) return;

    const check = this.checkForChanges();
    if (!check.hasChanges) return;

    event.preventDefault();
    this.logger.warn(this.t("closeWarningLog"), check);
    if (this.modalOpen) return;
    this.modalOpen = true;
    new CloseWarningModal(this.app, this.t, () => {
      this.modalOpen = false;
      this.allowNextClose = true;
      this.electronWindow?.close();
    }, () => {
      this.modalOpen = false;
    }).open();
  }

  private handleBeforeUnload(event: BeforeUnloadEvent): string | undefined {
    const check = this.checkForChanges();
    if (!check.hasChanges) return undefined;

    const message = this.t("closeWarningMessage");
    this.logger.warn(this.t("closeWarningLog"), check);
    event.preventDefault();
    event.returnValue = message;
    return message;
  }

  private checkForChanges(): CloseChangeCheck {
    const { settings, state } = this.getInput();
    if (!settings.warnBeforeClosingWithChanges || !isWindows() || !state?.baseline) return { hasChanges: false, localChanged: false, cloudChanged: false };
    if (!settings.localPath.trim() || !settings.cloudPath.trim()) return { hasChanges: false, localChanged: false, cloudChanged: false };
    return detectUnsyncedChangesBeforeClose(settings, state);
  }

  private getElectronAccess(): CloseElectronAccess | null {
    try {
      const electronWindow = window as unknown as { require?: (module: string) => CloseElectronAccess };
      return electronWindow.require?.("electron") ?? null;
    } catch {
      return null;
    }
  }
}

class CloseWarningModal extends Modal {
  private handled = false;

  constructor(
    app: App,
    private readonly t: Translate,
    private readonly onCloseAnyway: () => void,
    private readonly onCancel: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("safe-manual-sync-modal-container");
    contentEl.addClass("safe-manual-sync-close-modal");
    contentEl.createEl("h2", { text: this.t("closeWarningTitle") });
    contentEl.createEl("p", { text: this.t("closeWarningMessage") });
    contentEl.createEl("p", { cls: "safe-manual-sync-close-detail", text: this.t("closeWarningDetail") });

    const footer = contentEl.createDiv({ cls: "safe-manual-sync-modal-footer" });
    const cancelButton = footer.createEl("button", { text: this.t("closeWarningCancel") });
    cancelButton.type = "button";
    cancelButton.addEventListener("click", () => {
      this.handled = true;
      this.close();
      this.onCancel();
    });

    const closeButton = footer.createEl("button", { text: this.t("closeWarningCloseAnyway") });
    closeButton.type = "button";
    closeButton.addClass("mod-warning");
    closeButton.addEventListener("click", () => {
      this.handled = true;
      this.close();
      this.onCloseAnyway();
    });
  }

  onClose(): void {
    if (!this.handled) this.onCancel();
  }
}
