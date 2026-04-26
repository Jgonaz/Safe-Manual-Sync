import type { Plugin } from "obsidian";
import type { SafeManualSyncSettings } from "../settings/settings";
import type { SyncState } from "./sync-state";
import { CURRENT_STATE_VERSION } from "./sync-state";

interface PluginData {
  settings?: Partial<SafeManualSyncSettings>;
  state?: SyncState;
}

export class StateStore {
  constructor(private readonly plugin: Plugin) {}

  async loadAll(): Promise<PluginData> {
    const data = (await this.plugin.loadData()) as PluginData | null;
    return data ?? {};
  }

  async saveAll(data: PluginData): Promise<void> {
    await this.plugin.saveData(data);
  }

  async loadState(settings: SafeManualSyncSettings): Promise<SyncState> {
    const data = await this.loadAll();
    return data.state ?? {
      version: CURRENT_STATE_VERSION,
      localPath: settings.localPath,
      cloudPath: settings.cloudPath
    };
  }

  async saveState(state: SyncState): Promise<void> {
    const data = await this.loadAll();
    await this.saveAll({ ...data, state });
  }

  async loadSettings<T extends SafeManualSyncSettings>(defaults: T): Promise<T> {
    const data = await this.loadAll();
    return { ...defaults, ...(data.settings ?? {}) } as T;
  }

  async saveSettings(settings: SafeManualSyncSettings): Promise<void> {
    const data = await this.loadAll();
    await this.saveAll({ ...data, settings });
  }
}
