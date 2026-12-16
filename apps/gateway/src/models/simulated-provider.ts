import { estimateTokens } from "@/domain/pricing";
import type { ModelProvider } from "@/models/model-provider";

type Action = { owner: string; action: string; due: string | null };
type Finding = { file: string; line: number; severity: "low" | "medium" | "high"; message: string };

const COMMITMENT = /(?<!\p{L})(\p{Lu}\p{L}+(?: \p{Lu}\p{L}+)?) vai ([^\n.;!?]+)/gu;

const RULES: { pattern: RegExp; severity: Finding["severity"]; message: string }[] = [
  { pattern: /\[SECRET\]/, severity: "high", message: "Segredo escrito no código." },
  { pattern: /(?::|\bas)\s*any\b|<any>/, severity: "medium", message: "Uso de any desliga a checagem de tipos." },
  { pattern: /console\.log\(/, severity: "low", message: "console.log esquecido." },
  { pattern: /\bTODO\b/, severity: "low", message: "TODO pendente." },
];

export function extractActions(text: string): Action[] {
  return [...text.matchAll(COMMITMENT)].map((match) => {
    const [action = "", due] = match[2]!.split(/ até /);
    return { owner: match[1]!, action: action.trim(), due: due?.trim() ?? null };
  });
}

export function reviewDiff(diff: string): Finding[] {
  const findings: Finding[] = [];
  let file = "";
  let line = 0;

  for (const content of diff.split("\n")) {
    const hunk = /^@@ -\S+ \+(\d+)/.exec(content);
    if (content.startsWith("+++ ")) {
      file = content.slice(4).replace(/^b\//, "").trim();
      line = 0;
    } else if (hunk) {
      line = Number(hunk[1]);
    } else if (line > 0 && !content.startsWith("-")) {
      if (content.startsWith("+")) {
        for (const rule of RULES) {
          if (rule.pattern.test(content)) {
            findings.push({ file, line, severity: rule.severity, message: rule.message });
          }
        }
      }
      line += 1;
    }
  }
  return findings;
}

// Cobre só os casos da demonstração. Para o resto, admite que não sabe.
export function suggestFix(line: string): string | null {
  if (/(["'`])\[SECRET\]\1/.test(line)) {
    const name = /(\w+)["']?\s*[:=]\s*["'`]\[SECRET\]/.exec(line)?.[1] ?? "secret";
    const variable = name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();
    return line.replace(/(["'`])\[SECRET\]\1/, `process.env.${variable}`);
  }
  if (/^\s*console\.log\(.*\);?\s*$/.test(line)) return "";
  const typed = line.replace(/(:\s*|\bas\s+)any\b/g, "$1unknown");
  return typed === line ? null : typed;
}

// Tira itens do fim até caber no limite, para o JSON continuar válido.
function toJson<T>(key: string, items: T[], maxTokens: number): string {
  let kept = items.length;
  let text = JSON.stringify({ [key]: items });
  while (kept > 0 && estimateTokens(text) > maxTokens) {
    kept -= 1;
    text = JSON.stringify({ [key]: items.slice(0, kept) });
  }
  return text;
}

export const simulatedProvider: ModelProvider = {
  async generate({ task, input, maxOutputTokens }) {
    const full =
      task === "meeting_actions"
        ? toJson("actions", extractActions(input), maxOutputTokens)
        : task === "code_review"
          ? toJson("findings", reviewDiff(input), maxOutputTokens)
          : task === "code_fix"
            ? JSON.stringify({ replacement: suggestFix(input.slice(input.indexOf("\n") + 1)) })
            : input.slice(0, maxOutputTokens * 4);
    // Se nem a resposta mínima couber, não há saída: o custo não pode passar do reservado.
    const text = estimateTokens(full) <= maxOutputTokens ? full : "";

    return { text, inputTokens: estimateTokens(input), outputTokens: estimateTokens(text) };
  },
};
