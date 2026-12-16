import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

type Item = { owner?: string; due?: string | null; keywords?: string[]; file?: string; line?: number };
type Output = { owner?: string; due?: string | null; action?: string; file?: string; line?: number };

export type EvalCase = {
  group: string;
  name: string;
  task: string;
  input: string;
  repeat?: number;
  maxOutputTokens?: number;
  // Casos obrigatórios usam `expect`; casos de qualidade usam `items`.
  expect?: Record<string, unknown>;
  items?: Item[];
};

export type EvalFile = { minimums: Record<string, { found: number; correct: number }>; cases: EvalCase[] };
export type Send = (body: object) => Promise<{ status: number; body: Record<string, unknown> }>;

export function loadEvals(): EvalFile {
  return JSON.parse(readFileSync(new URL("../../evals/cases.json", import.meta.url), "utf8"));
}

function read(key: string, body: Record<string, unknown>): unknown {
  return key === "inputTokens" ? (body.usage as { inputTokens: number }).inputTokens : body[key];
}

function matches(expected: Item, got: Output): boolean {
  if (expected.file) return got.file === expected.file && got.line === expected.line;
  return (
    got.owner === expected.owner &&
    got.due === expected.due &&
    expected.keywords!.every((word) => got.action?.toLowerCase().includes(word))
  );
}

function outputItems(body: Record<string, unknown>): Output[] | null {
  try {
    const parsed = JSON.parse(body.output as string) as { actions?: Output[]; findings?: Output[] };
    return parsed.actions ?? parsed.findings ?? null;
  } catch {
    return null;
  }
}

export async function runEvals({ minimums, cases }: EvalFile, send: Send) {
  const required: { group: string; name: string; failures: string[] }[] = [];
  const totals = new Map<string, { expected: number; produced: number; matched: number; mistakes: string[] }>();

  for (const { group, name, task, input, repeat = 1, maxOutputTokens, expect, items } of cases) {
    const { status, body } = await send({ task, input: input.repeat(repeat), maxOutputTokens });

    if (expect) {
      const failures =
        status !== 200
          ? [`respondeu HTTP ${status}`]
          : Object.entries(expect)
              .filter(([key, value]) => !isDeepStrictEqual(read(key, body), value))
              .map(([key, value]) => `${key}: esperado ${JSON.stringify(value)}, veio ${JSON.stringify(read(key, body))}`);
      required.push({ group, name, failures });
      continue;
    }

    const total = totals.get(group) ?? { expected: 0, produced: 0, matched: 0, mistakes: [] };
    totals.set(group, total);
    const output = status === 200 ? outputItems(body) : null;
    const pending = [...(output ?? [])];
    let missed = 0;
    for (const expected of items!) {
      const index = pending.findIndex((got) => matches(expected, got));
      if (index < 0) missed += 1;
      else pending.splice(index, 1);
    }
    total.expected += items!.length;
    total.produced += output?.length ?? 0;
    total.matched += items!.length - missed;
    if (!output) total.mistakes.push(`${name}: resposta ilegível (HTTP ${status})`);
    else if (missed || pending.length) total.mistakes.push(`${name}: faltaram ${missed}, sobraram ${pending.length}`);
  }

  const quality = [...totals].map(([group, { expected, produced, matched, mistakes }]) => {
    const found = expected ? matched / expected : 1;
    // Não apontar nada quando havia o que achar não conta como acerto.
    const correct = produced ? matched / produced : expected ? 0 : 1;
    const minimum = minimums[group]!;
    return { group, found, correct, minimum, mistakes, passed: found >= minimum.found && correct >= minimum.correct };
  });

  const passed = required.every((r) => r.failures.length === 0) && quality.every((q) => q.passed);
  return { required, quality, passed };
}
