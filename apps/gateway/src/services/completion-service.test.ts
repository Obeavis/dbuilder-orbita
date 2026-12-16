import { describe, expect, it, vi } from "vitest";

import type { ModelProvider } from "@/models/model-provider";
import { createMemoryStore } from "@/repository/memory-store";
import { createCompletion } from "@/services/completion-service";
import { listAuditEvents } from "@/services/report-service";

const now = new Date("2026-12-16T12:00:00Z");
const ana = { tenantId: "acme", userId: "ana" };
const carla = { tenantId: "acme", userId: "carla" };

// A nota de referência da especificação: 100 tokens de entrada e 80 de saída.
const note = { task: "chat" as const, input: "a".repeat(400), maxOutputTokens: 500 };

function setup(generate?: ModelProvider["generate"]) {
  const provider = {
    generate: vi.fn(generate ?? (async () => ({ text: "ok", inputTokens: 100, outputTokens: 80 }))),
  };
  const dependencies = { store: createMemoryStore(now), provider, now: () => now, modelTimeoutMs: 50 };
  const auditFor = async (userId = "ana") => {
    const { events } = await listAuditEvents(dependencies.store, ana, 200);
    return events.filter((e) => e.userId === userId).reverse();
  };
  return { dependencies, provider, auditFor };
}

const failing = async () => {
  throw new Error("provider down");
};

describe("createCompletion", () => {
  it("answers with model, cost and budget, and records who asked", async () => {
    const { dependencies, auditFor } = setup();

    const response = await createCompletion(dependencies, ana, note, null);

    expect(response).toMatchObject({
      model: "orbita-small",
      routingReason: "default",
      currency: "BRL",
      cost: 0.026,
      budget: { status: "ok", limit: 500, spent: 0.026 },
    });
    expect((await auditFor()).map((e) => [e.event, e.userId, e.model, e.cost])).toEqual([
      ["requested", "ana", "orbita-small", 0],
      ["completed", "ana", "orbita-small", 0.026],
    ]);
  });

  it("warns on the first Marketing request and blocks the fifth, without calling the model", async () => {
    const { dependencies, provider, auditFor } = setup();

    const first = await createCompletion(dependencies, carla, note, null);
    expect(first.budget).toEqual({ status: "warning", limit: 1, spent: 0.816 });
    for (let i = 0; i < 3; i++) await createCompletion(dependencies, carla, note, null);

    await expect(createCompletion(dependencies, carla, note, null)).rejects.toMatchObject({ status: 402 });
    expect(provider.generate).toHaveBeenCalledTimes(4);
    expect((await auditFor("carla")).at(-1)).toMatchObject({ event: "blocked", cost: 0 });
  });

  it("charges nothing when the model fails, and frees the reservation", async () => {
    const { dependencies, auditFor } = setup(failing);

    await expect(createCompletion(dependencies, carla, note, null)).rejects.toMatchObject({ status: 502 });

    await dependencies.store.withTenant("acme", async (session) => {
      expect((await session.getBudget("acme-marketing", "2026-12")).spent).toBe(790_000);
      expect(await session.pendingReservations("acme-marketing", "2026-12")).toEqual([]);
    });
    expect((await auditFor("carla")).map((e) => e.event)).toEqual(["requested", "failed"]);
  });

  it("treats a model that takes too long as a failure", async () => {
    const { dependencies } = setup(() => new Promise(() => {}));

    await expect(createCompletion(dependencies, ana, note, null)).rejects.toMatchObject({ status: 502 });
  });

  it("ignores an expired reservation", async () => {
    const { dependencies } = setup();
    await dependencies.store.withTenant("acme", (session) =>
      session.saveReservation({
        id: "old",
        requestId: "old",
        teamId: "acme-marketing",
        userId: "carla",
        period: "2026-12",
        idempotencyKey: null,
        status: "PENDING",
        amount: 1_000_000,
        expiresAt: now,
      }),
    );

    await expect(createCompletion(dependencies, carla, note, null)).resolves.toBeDefined();
  });

  it("does not run or charge the same key twice", async () => {
    const { dependencies, provider } = setup();
    const first = await createCompletion(dependencies, ana, note, "key-1");

    await expect(createCompletion(dependencies, ana, note, "key-1")).rejects.toMatchObject({
      status: 409,
      details: { requestId: first.requestId },
    });
    expect(provider.generate).toHaveBeenCalledTimes(1);
  });

  it("lets the same key try again after a failure", async () => {
    const { dependencies, provider } = setup();
    provider.generate.mockImplementationOnce(failing);

    await expect(createCompletion(dependencies, ana, note, "key-2")).rejects.toMatchObject({ status: 502 });
    await expect(createCompletion(dependencies, ana, note, "key-2")).resolves.toMatchObject({ cost: 0.026 });
  });

  it("sends only placeholders to the model and masks what comes back", async () => {
    const { dependencies, provider, auditFor } = setup(async () => ({
      text: "o CPF é 987.654.321-00",
      inputTokens: 1,
      outputTokens: 1,
    }));
    const input = 'CPF 123.456.789-09, ana@x.io, password = "hunter2"';

    const response = await createCompletion(dependencies, ana, { ...note, input }, null);

    expect(provider.generate).toHaveBeenCalledWith(
      expect.objectContaining({ input: 'CPF [CPF], [EMAIL], password = "[SECRET]"' }),
    );
    expect(response.output).toBe("o CPF é [CPF]");
    expect(response.redactions).toEqual({ cpf: 1, email: 1, secret: 1 });
    expect(JSON.stringify(await auditFor())).not.toMatch(/123\.456|ana@x\.io|hunter2|987\.654/);
  });
});
