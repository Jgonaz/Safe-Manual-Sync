import { PluginSettingTab, Setting } from "obsidian";
import type { App } from "obsidian";
import type SafeManualSyncPlugin from "../main";
import { parseList, stringifyList } from "./settings";

export class SafeManualSyncSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: SafeManualSyncPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Safe Manual Sync" });

    new Setting(containerEl).setName("Vault local").addText((text) =>
      text.setValue(this.plugin.settings.localPath).onChange(async (value) => {
        this.plugin.settings.localPath = value.trim();
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName("Vault iCloud").addText((text) =>
      text.setValue(this.plugin.settings.cloudPath).onChange(async (value) => {
        this.plugin.settings.cloudPath = value.trim();
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName("Ruta de backups").addText((text) =>
      text.setValue(this.plugin.settings.backupPath).onChange(async (value) => {
        this.plugin.settings.backupPath = value.trim();
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName("Flags de robocopy").setDesc("Uno por línea o separados por coma. /MIR debe permanecer protegido por el planner.").addTextArea((text) =>
      text.setValue(stringifyList(this.plugin.settings.robocopyFlags)).onChange(async (value) => {
        this.plugin.settings.robocopyFlags = parseList(value);
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName("Archivos excluidos").addTextArea((text) =>
      text.setValue(stringifyList(this.plugin.settings.excludedFiles)).onChange(async (value) => {
        this.plugin.settings.excludedFiles = parseList(value);
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName("Carpetas excluidas").addTextArea((text) =>
      text.setValue(stringifyList(this.plugin.settings.excludedFolders)).onChange(async (value) => {
        this.plugin.settings.excludedFolders = parseList(value);
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName("Hash estricto").addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.strictHash).onChange(async (value) => {
        this.plugin.settings.strictHash = value;
        await this.plugin.saveSettings();
      })
    );
    new Setting(containerEl).setName("Tolerancia mtime ms").addText((text) =>
      text.setValue(String(this.plugin.settings.mtimeToleranceMs)).onChange(async (value) => {
        const parsed = Number(value);
        if (Number.isFinite(parsed) && parsed >= 0) {
          this.plugin.settings.mtimeToleranceMs = parsed;
          await this.plugin.saveSettings();
        }
      })
    );
    new Setting(containerEl).setName("Backup antes de operaciones destructivas").addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.backupBeforeDestructiveSync).onChange(async (value) => {
        this.plugin.settings.backupBeforeDestructiveSync = value;
        await this.plugin.saveSettings();
      })
    );
  }
}
