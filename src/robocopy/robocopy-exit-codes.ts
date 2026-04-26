export function isRobocopySuccess(exitCode: number | null): boolean {
  return exitCode !== null && exitCode < 8;
}

export function describeRobocopyExitCode(exitCode: number | null): string {
  if (exitCode === null) return "robocopy terminó sin código de salida; se trata como error.";
  if (exitCode < 8) return `robocopy exit code ${exitCode}: éxito o diferencias copiadas.`;
  return `robocopy exit code ${exitCode}: error.`;
}
