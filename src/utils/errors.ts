export class SafeSyncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeSyncError";
  }
}
