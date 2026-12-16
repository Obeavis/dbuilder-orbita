import "server-only";
import { z } from "zod";

import type { Budget, Result } from "@/lib/types";

const GATEWAY_URL = process.env.GATEWAY_URL ?? "http://127.0.0.1:3333";

const budgetSchema = z.object({ limit: z.number(), spent: z.number(), status: z.enum(["ok", "warning"]) });

const completionSchema = z.object({
  output: z.string(),
  currency: z.string(),
  cost: z.number(),
  budget: budgetSchema,
  redactions: z.object({ cpf: z.number(), email: z.number(), secret: z.number() }),
});

const actionsSchema = z.object({
  actions: z.array(z.object({ owner: z.string(), action: z.string(), due: z.string().nullable() })),
});

// Só afirmamos que nada foi cobrado quando o Gateway garante isso.
const MESSAGES: Record<number, string> = {
  401: "Esse usuário não tem mais acesso. Escolha outro em “Entrar como”.",
  402: "O orçamento da equipe não cobre este pedido. Nada foi cobrado.",
  409: "Esse pedido já foi enviado. Clique em gerar outra vez para um novo.",
  422: "O texto precisa ter entre 1 e 50.000 caracteres.",
  502: "O modelo falhou. Nada foi cobrado, pode tentar de novo.",
};
const UNKNOWN = "Não foi possível gerar as ações agora. Tente de novo em instantes.";

function call(apiKey: string, path: string, init: RequestInit = {}) {
  return fetch(`${GATEWAY_URL}${path}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    headers: { authorization: `Bearer ${apiKey}`, ...init.headers },
  });
}

export async function getBudget(apiKey: string): Promise<Budget | null> {
  try {
    const response = await call(apiKey, "/v1/budget");
    if (!response.ok) return null;
    return budgetSchema.extend({ currency: z.string() }).parse(await response.json());
  } catch {
    return null;
  }
}

export async function meetingActions(apiKey: string, input: string, idempotencyKey: string): Promise<Result> {
  try {
    const response = await call(apiKey, "/v1/completions", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify({ task: "meeting_actions", input }),
    });
    if (!response.ok) {
      const budget = (await getBudget(apiKey)) ?? undefined;
      return { ok: false, message: MESSAGES[response.status] ?? UNKNOWN, budget };
    }

    const { output, currency, cost, budget, redactions } = completionSchema.parse(await response.json());
    const { actions } = actionsSchema.parse(JSON.parse(output));
    return { ok: true, actions, cost, budget: { ...budget, currency }, redactions };
  } catch {
    return { ok: false, message: UNKNOWN };
  }
}
