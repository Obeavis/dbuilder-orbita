import { z } from "zod";

import {
  ask,
  clean,
  describeFinding,
  EXIT,
  formatMoney,
  MISSING_KEY,
  parseOutput,
  reviewDiff,
  type Finding,
  type Gateway,
} from "@/review";
import type { Workspace } from "@/workspace";

export const MAX_REVIEWS = 3;
// Cada correção é uma chamada paga, mesmo que a pessoa recuse.
export const MAX_FIXES = 10;

const fixSchema = z.object({ replacement: z.string().nullable() });
const PLACEHOLDER = /\[(?:CPF|EMAIL|SECRET)\]/;

export type AgentOptions = {
  workspace: Workspace;
  url: string;
  apiKey: string | undefined;
  write: (line: string) => void;
  confirm: (question: string) => Promise<boolean>;
  send?: typeof fetch;
};

export async function fixAgent({ workspace, url, apiKey, write, confirm, send = fetch }: AgentOptions): Promise<number> {
  if (!apiKey) {
    write(MISSING_KEY);
    return EXIT.notReviewed;
  }
  const gateway: Gateway = { url, apiKey, send };
  let calls = 0;
  let fixes = 0;
  // Em milionésimos, para não somar ponto flutuante.
  let cost = 0;
  const serious = new Set<string>();
  let currency = "BRL";
  const count = (answer: { cost: number; currency: string }) => {
    calls += 1;
    cost += Math.round(answer.cost * 1_000_000);
    currency = answer.currency;
  };
  const finish = (code: number) => {
    if (calls > 0) write(`\nO agente fez ${calls} chamadas, custo total ${formatMoney(cost / 1_000_000, currency, 4)}.`);
    return code;
  };
  const stop = (message: string) => {
    write(message);
    return finish(EXIT.notReviewed);
  };

  // Devolve true se o arquivo mudou.
  async function propose(finding: Finding): Promise<boolean | { failure: string }> {
    const { file, line, message } = finding;
    write(`\n${describeFinding(finding)}`);

    const current = workspace.readLine(file, line);
    if (current === null) {
      write("  Pulado: o arquivo tem mudanças fora do stage ou não está em UTF-8.");
      return false;
    }
    fixes += 1;
    const result = await ask(gateway, "code_fix", `${message}\n${current}`, 200);
    if ("failure" in result) return result;
    count(result.answer);

    const replacement = parseOutput(fixSchema, result.answer.output)?.replacement;
    if (replacement === null || replacement === undefined) {
      write("  Não sei corrigir este. Fica para você.");
      return false;
    }
    if (PLACEHOLDER.test(replacement) || /[^\P{Cc}\t]/u.test(replacement)) {
      write("  A correção proposta não é segura para aplicar. Fica para você.");
      return false;
    }

    // Linha com achado grave não é mostrada: ela pode ter o próprio segredo.
    if (!serious.has(`${file}:${line}`)) write(`  - ${clean(current.trim())}`);
    write(replacement === "" ? "  (apagar a linha)" : `  + ${replacement.trim()}`);
    if (!(await confirm("  Aplicar? [s/N] "))) return false;

    if (workspace.replaceLine(file, line, current, replacement)) return true;
    write("  Pulado: o arquivo mudou enquanto você decidia.");
    return false;
  }

  for (let round = 1; ; round++) {
    const diff = workspace.stagedDiff();
    if (!diff.trim()) {
      write("Nada no stage. Use git add antes de revisar.");
      return finish(EXIT.ok);
    }
    const result = await reviewDiff(gateway, diff);
    if ("failure" in result) return stop(result.failure);
    count(result.answer);

    const { findings } = result;
    const code = findings.some((f) => f.severity === "high") ? EXIT.mustFix : EXIT.ok;
    if (findings.length === 0) {
      write("\nNenhum problema encontrado.");
      return finish(code);
    }
    if (round === MAX_REVIEWS) {
      write("\nLimite de revisões atingido. Ainda restam:");
      for (const finding of findings) write(describeFinding(finding));
      return finish(code);
    }

    write(`\nRevisão ${round}: ${findings.length} achado(s).`);
    let changed = false;
    const touched = new Set<string>();
    serious.clear();
    for (const f of findings) if (f.severity === "high") serious.add(`${f.file}:${f.line}`);
    // De baixo para cima, para apagar uma linha não deslocar os achados seguintes.
    for (const finding of [...findings].sort((a, b) => b.line - a.line)) {
      if (touched.has(`${finding.file}:${finding.line}`)) continue;
      if (fixes === MAX_FIXES) {
        write(`\nLimite de ${MAX_FIXES} correções por execução atingido.`);
        break;
      }
      const outcome = await propose(finding);
      if (typeof outcome !== "boolean") return stop(outcome.failure);
      if (outcome) {
        touched.add(`${finding.file}:${finding.line}`);
        changed = true;
      }
    }
    if (!changed) return finish(code);
  }
}
