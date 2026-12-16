import { randomUUID } from "node:crypto";

import {
  blocksSameKey,
  budgetPeriod,
  budgetStatus,
  fitsBudget,
  RESERVATION_TTL_MS,
  reservedAmount,
} from "@/domain/budget";
import { AppError, unauthenticated } from "@/domain/errors";
import { maskSensitiveData } from "@/domain/masking";
import { costInMicros, CURRENCY, estimateTokens, toCurrencyUnits } from "@/domain/pricing";
import { routeModel, type Task } from "@/domain/routing";
import type { ModelProvider, ModelRequest, ModelResult } from "@/models/model-provider";
import type { AuditEvent, Identity, Store } from "@/repository/store";

export type CompletionDependencies = {
  store: Store;
  provider: ModelProvider;
  now: () => Date;
  modelTimeoutMs: number;
};

export type CompletionInput = { task: Task; input: string; maxOutputTokens: number };

async function callModel(provider: ModelProvider, request: ModelRequest, timeoutMs: number): Promise<ModelResult> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("model timeout")), timeoutMs);
  });
  try {
    return await Promise.race([provider.generate(request), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function createCompletion(
  { store, provider, now, modelTimeoutMs }: CompletionDependencies,
  identity: Identity,
  { task, input, maxOutputTokens }: CompletionInput,
  idempotencyKey: string | null,
) {
  const masked = maskSensitiveData(input);
  const inputTokens = estimateTokens(masked.text);
  const { model, reason } = routeModel(task, inputTokens);
  const estimate = costInMicros(model, inputTokens, maxOutputTokens);
  const requestId = randomUUID();
  const startedAt = now();
  const period = budgetPeriod(startedAt);
  const { redactions } = masked;

  const event = (teamId: string, overrides: Pick<AuditEvent, "event"> & Partial<AuditEvent>): AuditEvent => ({
    requestId,
    createdAt: now(),
    teamId,
    userId: identity.userId,
    task,
    model,
    routingReason: reason,
    inputTokens,
    outputTokens: 0,
    cost: 0,
    currency: CURRENCY,
    redactions: redactions.cpf + redactions.email + redactions.secret,
    ...overrides,
  });

  // Os erros saem daqui como valor: lançar dentro da transação desfaria a auditoria.
  const reservation = await store.withTenant(identity.tenantId, async (session) => {
    const user = await session.findUser(identity.userId);
    if (!user) throw unauthenticated();

    const { limit, spent } = await session.lockBudget(user.teamId, period);
    const previous = idempotencyKey ? await session.findReservationByKey(user.id, idempotencyKey) : null;
    if (previous && blocksSameKey(previous, startedAt)) {
      return { kind: "duplicate" as const, requestId: previous.requestId };
    }

    const reserved = reservedAmount(await session.pendingReservations(user.teamId, period), startedAt);
    if (!fitsBudget({ limit, spent, reserved, estimate })) {
      await session.appendAudit(event(user.teamId, { event: "blocked" }));
      return { kind: "blocked" as const };
    }

    await session.saveReservation({
      id: previous?.id ?? randomUUID(),
      requestId,
      teamId: user.teamId,
      userId: user.id,
      period,
      idempotencyKey,
      status: "PENDING",
      amount: estimate,
      expiresAt: new Date(startedAt.getTime() + RESERVATION_TTL_MS),
    });
    await session.appendAudit(event(user.teamId, { event: "requested" }));
    return { kind: "reserved" as const, teamId: user.teamId };
  });

  if (reservation.kind === "duplicate") {
    throw new AppError(409, "DUPLICATE_REQUEST", "Este pedido já foi recebido.", {
      requestId: reservation.requestId,
    });
  }
  if (reservation.kind === "blocked") {
    throw new AppError(402, "BUDGET_EXCEEDED", "O orçamento da equipe neste mês não cobre este pedido.");
  }
  const { teamId } = reservation;

  let result: ModelResult;
  try {
    result = await callModel(provider, { model, task, input: masked.text, maxOutputTokens }, modelTimeoutMs);
  } catch {
    await store.withTenant(identity.tenantId, async (session) => {
      await session.lockBudget(teamId, period);
      await session.closeReservation(requestId, "RELEASED");
      await session.appendAudit(event(teamId, { event: "failed" }));
    });
    throw new AppError(502, "MODEL_UNAVAILABLE", "O modelo não respondeu. Nada foi cobrado.");
  }

  const cost = costInMicros(model, result.inputTokens, result.outputTokens);
  const budget = await store.withTenant(identity.tenantId, async (session) => {
    await session.lockBudget(teamId, period);
    await session.addSpent(teamId, period, cost);
    await session.closeReservation(requestId, "COMPLETED");
    await session.appendAudit(
      event(teamId, {
        event: "completed",
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cost,
      }),
    );
    return session.getBudget(teamId, period);
  });

  return {
    requestId,
    model,
    routingReason: reason,
    // Um modelo real pode gerar um dado sensível por conta própria.
    output: maskSensitiveData(result.text).text,
    usage: { inputTokens: result.inputTokens, outputTokens: result.outputTokens },
    currency: CURRENCY,
    cost: toCurrencyUnits(cost),
    budget: {
      status: budgetStatus(budget.spent, budget.limit),
      limit: toCurrencyUnits(budget.limit),
      spent: toCurrencyUnits(budget.spent),
    },
    redactions,
  };
}
