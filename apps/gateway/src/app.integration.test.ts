import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { afterAll, describe, expect, inject, it } from "vitest";

import { buildApp, type AppOptions } from "@/app";
import type { ModelProvider } from "@/models/model-provider";
import { simulatedProvider } from "@/models/simulated-provider";
import { createPrismaClient, createPrismaStore } from "@/repository/prisma-store";

const client = createPrismaClient(inject("appDatabaseUrl"));
const store = createPrismaStore(client);

afterAll(() => client.$disconnect());

const bearer = (user: string) => ({ authorization: `Bearer orbita-demo-${user}` });

// Cada teste usa um mês diferente, em que ninguém gastou nada ainda.
function setup(month: string, options: Partial<AppOptions> = {}) {
  const app = buildApp({ store, now: () => new Date(`${month}-15T12:00:00Z`), ...options });
  const ask = (user: string, payload: object, headers: object = {}) =>
    app.inject({ method: "POST", url: "/v1/completions", headers: { ...bearer(user), ...headers }, payload });
  const audit = async (user: string) => {
    const response = await app.inject({ url: "/v1/audit?limit=200", headers: bearer(user) });
    return response.json().events as { requestId: string; event: string }[];
  };
  return { ask, audit };
}

// Demora um pouco, para dois pedidos ficarem em andamento ao mesmo tempo.
const slowProvider: ModelProvider = {
  generate: async (request) => {
    await setTimeout(100);
    return simulatedProvider.generate(request);
  },
};

const failingProvider: ModelProvider = {
  generate: async () => {
    throw new Error("down");
  },
};

const chat = { task: "chat", input: "olá" };
const review = { task: "code_review", input: "+++ b/a.ts", maxOutputTokens: 200 };

describe("gateway API on Postgres", () => {
  it("keeps the audit of one tenant away from another", async () => {
    const { ask, audit } = setup("2032-01");

    const { requestId } = (await ask("ana", chat)).json();

    expect((await audit("ana")).map((e) => e.requestId)).toContain(requestId);
    expect((await audit("diego")).map((e) => e.requestId)).not.toContain(requestId);
  });

  it("lets only one of two simultaneous requests use the last of the budget", async () => {
    const { ask } = setup("2032-02", { provider: slowProvider });

    const responses = await Promise.all([ask("carla", review), ask("carla", review)]);

    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 402]);
  });

  it("runs only one of two simultaneous requests with the same key", async () => {
    const { ask } = setup("2032-03", { provider: slowProvider });
    const headers = { "idempotency-key": randomUUID() };

    const responses = await Promise.all([ask("ana", chat, headers), ask("ana", chat, headers)]);

    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  });

  it("keeps the blocked and failed events after answering with an error", async () => {
    const { ask, audit } = setup("2032-04", { provider: failingProvider });

    const blocked = await ask("carla", { ...review, maxOutputTokens: 2000 });
    const failed = await ask("carla", chat);

    expect([blocked.statusCode, failed.statusCode]).toEqual([402, 502]);
    const newest = (await audit("ana")).slice(0, 3);
    expect(newest.map((e) => e.event)).toEqual(["failed", "requested", "blocked"]);
  });
});
