export function isRobocopySuccess(exitCode: number | null): boolean {
  return exitCode !== null && exitCode < 8;
}

export function describeRobocopyExitCode(
  exitCode: number | null,
  messages = {
    nullExit: "robocopy terminó sin código de salida; se trata como error.",
    successExit: (code: number) => `robocopy exit code ${code}: éxito o diferencias copiadas.`,
    errorExit: (code: number) => `robocopy exit code ${code}: error.`
  }
): string {
  if (exitCode === null) return messages.nullExit;
  if (exitCode < 8) return messages.successExit(exitCode);
  return messages.errorExit(exitCode);
}
