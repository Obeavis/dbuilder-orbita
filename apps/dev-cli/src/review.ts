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
const clean = (text: string) => text.replace(/\p{Cc}/gu, "");

export async function review({ diff, url, apiKey, write, send = fetch }: ReviewOptions): Promise<number> {
  const stop = (message: string) => {
    write(message);
    return EXIT.notReviewed;
  };

  if (!diff.trim()) {
    write("Nada no stage. Use git add antes de revisar.");
    return EXIT.ok;
  }
  if (!apiKey) return stop("Defina a variável ORBITA_API_KEY com a sua chave.");
  if (diff.length > MAX_INPUT) {
    return stop("O diff passa de 50.000 caracteres. Faça um commit menor.");
  }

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
      body: JSON.stringify({ task: "code_review", input: diff, maxOutputTokens: 1000 }),
      signal: AbortSignal.timeout(90_000),
    });
    status = response.status;
    body = await response.json();
  } catch {
    return stop(`Não foi possível falar com o Gateway em ${url}.`);
  }

  if (status !== 200) {
    const failure = errorSchema.safeParse(body);
    return stop(failure.success ? clean(failure.data.error.message) : `O Gateway respondeu HTTP ${status}.`);
  }

  let answer: z.infer<typeof responseSchema>;
  let findings: z.infer<typeof findingsSchema>["findings"];
  try {
    answer = responseSchema.parse(body);
    findings = findingsSchema.parse(JSON.parse(answer.output)).findings;
  } catch {
    return stop("A resposta do Gateway veio em um formato inesperado.");
  }

  if (findings.length === 0) write("Nenhum problema encontrado.");
  for (const { file, line, severity, message } of findings) {
    write(`${SEVERITY[severity]}  ${clean(file)}:${line}  ${clean(message)}`);
  }

  const { model, currency, cost, budget, redactions } = answer;
  const hidden = redactions.cpf + redactions.email + redactions.secret;
  write("");
  if (hidden > 0) write(`Dados sensíveis mascarados antes do modelo: ${hidden}`);
  write(`Modelo ${clean(model)}, custo ${formatMoney(cost, currency, 4)}`);
  write(`Orçamento do mês: ${formatMoney(budget.spent, currency)} de ${formatMoney(budget.limit, currency)}`);
  if (budget.status === "warning") write("Atenção: a equipe já usou 80% ou mais do orçamento.");

  return findings.some((f) => f.severity === "high") ? EXIT.mustFix : EXIT.ok;
}
