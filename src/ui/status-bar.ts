import type { Logger } from "../logging/logger";

export class SafeSyncStatusBar {
  constructor(private readonly element: HTMLElement, private readonly logger: Logger) {}

  setText(text: string): void {
    this.element.setText(`Safe Sync: ${text}`);
    this.logger.info(`Status: ${text}`);
  }
}
