import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { readStagedDiff } from "@/git";

export interface Workspace {
  stagedDiff(): string;
  // null quando o arquivo não pode ser alterado sem misturar trabalho que não está no stage.
  readLine(file: string, line: number): string | null;
  // false quando o arquivo mudou desde a leitura, e nada é gravado.
  replaceLine(file: string, line: number, expected: string, replacement: string): boolean;
}

export function gitWorkspace(directory: string): Workspace {
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "core.quotepath=false", ...args], {
      cwd: directory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  const root = git("rev-parse", "--show-toplevel").trim();
  const names = (...args: string[]) => git("diff", "--name-only", ...args).split("\n");

  function readLines(file: string): string[] | null {
    // O nome vem da resposta do modelo: só vale se for um arquivo que está no stage.
    if (!names("--staged").includes(file) || names().includes(file)) return null;
    const bytes = readFileSync(join(root, file));
    const text = bytes.toString("utf8");
    // Regravar um arquivo em outra codificação estragaria os acentos.
    return Buffer.from(text).equals(bytes) ? text.split("\n") : null;
  }
  const lineAt = (lines: string[] | null, line: number) => lines?.[line - 1]?.replace(/\r$/, "") ?? null;

  return {
    stagedDiff: () => readStagedDiff(directory),

    readLine: (file, line) => lineAt(readLines(file), line),

    replaceLine(file, line, expected, replacement) {
      // Confere de novo: a pessoa pode ter editado o arquivo enquanto decidia.
      const lines = readLines(file);
      if (!lines || lineAt(lines, line) !== expected) return false;
      const ending = lines[line - 1]?.endsWith("\r") ? "\r" : "";
      lines.splice(line - 1, 1, ...(replacement === "" ? [] : [replacement + ending]));
      writeFileSync(join(root, file), lines.join("\n"));
      git("add", "--", `:(top,literal)${file}`);
      return true;
    },
  };
}
