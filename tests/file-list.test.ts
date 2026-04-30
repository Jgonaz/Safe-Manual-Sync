import { describe, expect, it } from "vitest";
import { summarizeListedFiles } from "../src/ui/file-list";
import type { Translate } from "../src/i18n";

describe("summarizeListedFiles", () => {
  it("groups .obsidian files before visible paths", () => {
    const t: Translate = (_key, replacements) => `Hay (${replacements?.count}) número de archivos de configuración de .obsidian`;
    const result = summarizeListedFiles(["note.md", ".obsidian/workspace.json", ".obsidian/plugins/a/data.json"], t);

    expect(result).toEqual(["Hay (2) número de archivos de configuración de .obsidian", "note.md"]);
  });
});
