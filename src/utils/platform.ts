export const WINDOWS_ONLY_MESSAGE = "Safe Manual Sync solo está disponible en Windows porque depende de robocopy.";

export function isWindows(): boolean {
  return process.platform === "win32";
}
