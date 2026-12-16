import { randomUUID } from "node:crypto";
import { z } from "zod";

const responseSchema = z.object({
  model: z.string(),
  output: z.string(),
  currency: z.string(),
  cost: z.number(),
  budget: z.object({ status: z.enum(["ok", "warning"]), limit: z.number(), spent: z.number() }),
  redactions: z.object({ cpf: z.number(), email: z.number(), secret: z.number() }),
});

const findingsSchema = z.object({
  findings: z.array(
    z.object({ file: z.string(), line: z.number(), severity: z.enum(["low", "medium", "high"]), message: z.string() }),
  ),
});

const errorSchema = z.object({ error: z.object({ message: z.string() }) });

const SEVERITY = { high: "ALTA", medium: "MÉDIA", low: "BAIXA" } as const;
const MAX_INPUT = 50_000;

export const EXIT = { ok: 0, mustFix: 1, notReviewed: 2 } as const;

export type ReviewOptions = {
  diff: string;
  url: string;
  apiKey: string | undefined;
  write: (line: string) => void;
  send?: typeof fetch;
};

// O custo de um pedido pode ser menor que um centavo, por isso aceita mais casas.
export function formatMoney(value: number, currency: string, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency, maximumFractionDigits }).format(value);
}

// O texto vem do modelo e do diff: tirar caracteres de controle evita que mexam no terminal.
export const clean = (text: string) => text.replace(/\p{Cc}/gu, "");

export const MISSING_KEY = "Defina a variável ORBITA_API_KEY com a sua chave.";
const UNEXPECTED = "A resposta do Gateway veio em um formato inesperado.";

export type Gateway = { url: string; apiKey: string; send: typeof fetch };
export type Answer = z.infer<typeof responseSchema>;
export type Finding = z.infer<typeof findingsSchema>["findings"][number];

// Erros voltam como texto pronto para mostrar, sem nunca citar o que foi enviado.
export async function ask(
  { url, apiKey, send }: Gateway,
  task: "code_review" | "code_fix",
  input: string,
  maxOutputTokens: number,
): Promise<{ answer: Answer } | { failure: string }> {
  let status: number;
  let body: unknown;
  try {
    const response = await send(`${url}/v1/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "idempotency-key": randomUUID(),
      },
      body: JSON.stringify({ task, input, maxOutputTokens }),
      signal: AbortSignal.timeout(90_000),
    });
    status = response.status;
    body = await response.json();
  } catch {
    return { failure: `Não foi possível falar com o Gateway em ${url}.` };
  }

  if (status !== 200) {
    const failure = errorSchema.safeParse(body);
    return { failure: failure.success ? clean(failure.data.error.message) : `O Gateway respondeu HTTP ${status}.` };
  }
  const answer = responseSchema.safeParse(body);
  return answer.success ? { answer: answer.data } : { failure: UNEXPECTED };
}

export function parseOutput<T>(schema: z.ZodType<T>, output: string): T | null {
  try {
    return schema.parse(JSON.parse(output));
  } catch {
    return null;
  }
}

export async function reviewDiff(gateway: Gateway, diff: string) {
  if (diff.length > MAX_INPUT) return { failure: "O diff passa de 50.000 caracteres. Faça um commit menor." };

  const result = await ask(gateway, "code_review", diff, 1000);
  if ("failure" in result) return result;
  const parsed = parseOutput(findingsSchema, result.answer.output);
  return parsed ? { answer: result.answer, findings: parsed.findings } : { failure: UNEXPECTED };
}

export function describeFinding({ file, line, severity, message }: Finding): string {
  return `${SEVERITY[severity]}  ${clean(file)}:${line}  ${clean(message)}`;
}

export async function review({ diff, url, apiKey, write, send = fetch }: ReviewOptions): Promise<number> {
  const stop = (message: string) => {
    write(message);
    return EXIT.notReviewed;
  };

  if (!diff.trim()) {
    write("Nada no stage. Use git add antes de revisar.");
    return EXIT.ok;
  }
  if (!apiKey) return stop(MISSING_KEY);

  const result = await reviewDiff({ url, apiKey, send }, diff);
  if ("failure" in result) return stop(result.failure);
  const { answer, findings } = result;

  if (findings.length === 0) write("Nenhum problema encontrado.");
  for (const finding of findings) write(describeFinding(finding));

  const { model, currency, cost, budget, redactions } = answer;
  const hidden = redactions.cpf + redactions.email + redactions.secret;
  write("");
  if (hidden > 0) write(`Dados sensíveis mascarados antes do modelo: ${hidden}`);
  write(`Modelo ${clean(model)}, custo ${formatMoney(cost, currency, 4)}`);
  write(`Orçamento do mês: ${formatMoney(budget.spent, currency)} de ${formatMoney(budget.limit, currency)}`);
  if (budget.status === "warning") write("Atenção: a equipe já usou 80% ou mais do orçamento.");

  return findings.some((f) => f.severity === "high") ? EXIT.mustFix : EXIT.ok;
}
