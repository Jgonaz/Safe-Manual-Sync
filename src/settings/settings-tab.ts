import { Notice, Platform, PluginSettingTab, Setting } from "obsidian";
import type { App } from "obsidian";
import type { Translate } from "../i18n";
import type SafeManualSyncPlugin from "../main";
import { parseList, stringifyList } from "./settings";

interface ElectronDialog {
  showOpenDialog(options: { properties: string[]; title?: string; defaultPath?: string }): Promise<{ canceled: boolean; filePaths: string[] }>;
}

interface ElectronAccess {
  remote?: { dialog?: ElectronDialog };
  dialog?: ElectronDialog;
}

declare global {
  interface Window {
    require?: (module: string) => ElectronAccess;
  }
}

export class SafeManualSyncSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: SafeManualSyncPlugin, private readonly t: Translate) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    const title = containerEl.createEl("h1", { text: this.t("settingsTitle") });
    title.style.fontSize = "28px";
    title.style.fontWeight = "700";
    title.style.margin = "0 0 16px";
    const warning = containerEl.createDiv({ cls: "safe-manual-sync-warning" });
    warning.style.margin = "0 0 20px";
    warning.style.padding = "14px 16px";
    warning.style.border = "2px solid var(--text-warning)";
    warning.style.borderRadius = "8px";
    warning.style.background = "rgba(255, 221, 0, 0.08)";
    const warningTitle = warning.createEl("h2", { text: this.t("settingsBackupWarningTitle") });
    warningTitle.style.margin = "0 0 8px";
    warningTitle.style.fontSize = "20px";
    warningTitle.style.fontWeight = "700";
    warningTitle.style.color = "var(--text-warning)";
    const warningBody = warning.createEl("p", { text: this.t("settingsBackupWarningBody") });
    warningBody.style.margin = "0";
    warningBody.style.fontWeight = "600";
    const instructions = containerEl.createDiv({ cls: "safe-manual-sync-instructions" });
    instructions.style.margin = "0 0 20px";
    instructions.style.padding = "12px 14px";
    instructions.style.border = "1px solid var(--background-modifier-border)";
    instructions.style.borderRadius = "8px";
    instructions.style.background = "var(--background-secondary)";
    instructions.createEl("h2", { text: this.t("settingsInstructionsTitle") });
    const list = instructions.createEl("ol");
    list.createEl("li", { text: this.t("settingsInstructionStep1") });
    list.createEl("li", { text: this.t("settingsInstructionStep2") });
    list.createEl("li", { text: this.t("settingsInstructionStep3") });
    list.createEl("li", { text: this.t("settingsInstructionStep4") });
    list.createEl("li", { text: this.t("settingsInstructionStep5") });

    this.addDirectorySetting(containerEl, this.t("localVault"), this.plugin.settings.localPath, async (value) => {
        this.plugin.settings.localPath = value.trim();
        await this.plugin.saveSettings();
      });
    this.addDirectorySetting(containerEl, this.t("cloudVault"), this.plugin.settings.cloudPath, async (value) => {
        this.plugin.settings.cloudPath = value.trim();
        await this.plugin.saveSettings();
      });
    this.addDirectorySetting(containerEl, this.t("backupPath"), this.plugin.settings.backupPath, async (value) => {
        this.plugin.settings.backupPath = value.trim();
        await this.plugin.saveSettings();
      }, { backupButton: true });
    new Setting(containerEl).setName(this.t("robocopyFlags")).setDesc(this.t("robocopyFlagsDesc")).addTextArea((text) =>
      text.setValue(stringifyList(this.plugin.settings.robocopyFlags)).onChange(async (value) => {
        this.plugin.settings.robocopyFlags = parseList(value);
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName(this.t("excludedFiles")).addTextArea((text) =>
      text.setValue(stringifyList(this.plugin.settings.excludedFiles)).onChange(async (value) => {
        this.plugin.settings.excludedFiles = parseList(value);
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName(this.t("excludedFolders")).addTextArea((text) =>
      text.setValue(stringifyList(this.plugin.settings.excludedFolders)).onChange(async (value) => {
        this.plugin.settings.excludedFolders = parseList(value);
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName(this.t("ignoreMtimeForFiles")).setDesc(this.t("ignoreMtimeForFilesDesc")).addTextArea((text) =>
      text.setValue(stringifyList(this.plugin.settings.ignoreMtimeForFiles)).onChange(async (value) => {
        this.plugin.settings.ignoreMtimeForFiles = parseList(value);
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName(this.t("strictHash")).addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.strictHash).onChange(async (value) => {
        this.plugin.settings.strictHash = value;
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName(this.t("mtimeTolerance")).addText((text) =>
      text.setValue(String(this.plugin.settings.mtimeToleranceMs)).onChange(async (value) => {
        const parsed = Number(value);
        if (Number.isFinite(parsed) && parsed >= 0) {
          this.plugin.settings.mtimeToleranceMs = parsed;
          await this.plugin.saveSettings();
        }
      })
    );
    new Setting(containerEl).setName(this.t("backupBeforeDestructive")).addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.backupBeforeDestructiveSync).onChange(async (value) => {
        this.plugin.settings.backupBeforeDestructiveSync = value;
        await this.plugin.saveSettings();
      })
    ).setDesc(this.t("backupBeforeDestructiveDesc"));
    new Setting(containerEl).setName(this.t("enableAssistedReconcile")).addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.enableAssistedReconcile).onChange(async (value) => {
        this.plugin.settings.enableAssistedReconcile = value;
        await this.plugin.saveSettings();
      })
    ).setDesc(this.t("enableAssistedReconcileDesc"));
    new Setting(containerEl).setName(this.t("warnBeforeClosingWithChanges")).addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.warnBeforeClosingWithChanges).onChange(async (value) => {
        this.plugin.settings.warnBeforeClosingWithChanges = value;
        await this.plugin.saveSettings();
      })
    ).setDesc(this.t("warnBeforeClosingWithChangesDesc"));
  }

  private addDirectorySetting(
    containerEl: HTMLElement,
    name: string,
    value: string,
    onChange: (value: string) => Promise<void>,
    options: { backupButton?: boolean } = {}
  ): void {
    let currentValue = value;
    let updateText: ((value: string) => void) | undefined;
    const setting = new Setting(containerEl).setName(name);
    if (options.backupButton) {
      setting.addButton((button) => {
        button.setButtonText(this.t("createBackup")).onClick(() => void this.plugin.createManualBackup());
      });
    }
    setting
      .addText((text) => {
        updateText = (next) => text.setValue(next);
        text.setValue(value).onChange(async (nextValue) => {
          currentValue = nextValue;
          await onChange(nextValue);
        });
      })
      .addButton((button) => {
        button.setButtonText(this.t("browse")).onClick(async () => {
          const selected = await this.pickDirectory(currentValue);
          if (!selected) return;
          currentValue = selected;
          updateText?.(selected);
          await onChange(selected);
        });
      });
  }

  private async pickDirectory(defaultPath: string): Promise<string | null> {
    if (!Platform.isDesktopApp) {
      new Notice(this.t("directoryPickerDesktopOnly"));
      return null;
    }
    const dialog = this.getElectronDialog();
    if (!dialog) {
      new Notice(this.t("directoryPickerUnavailable"));
      return null;
    }
    const result = await dialog.showOpenDialog({
      title: this.t("selectFolder"),
      defaultPath,
      properties: ["openDirectory", "createDirectory"]
    });
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  }

  private getElectronDialog(): ElectronDialog | null {
    try {
      const electron = window.require?.("electron");
      return electron?.remote?.dialog ?? electron?.dialog ?? null;
    } catch {
      return null;
    }
  }
}
