import { describe, expect, it } from "vitest";

import { buildApp, type AppOptions } from "@/app";
import { createMemoryStore } from "@/repository/memory-store";

const now = new Date("2026-12-16T12:00:00Z");
const bearer = (key: string) => ({ authorization: `Bearer ${key}` });
const ana = bearer("orbita-demo-ana");
const chat = { task: "chat", input: "olá" };
const cpf = "123.456.789-09";

function setup(options: Partial<AppOptions> = {}) {
  return buildApp({ store: createMemoryStore(now), now: () => now, ...options });
}

describe("gateway API", () => {
  it("reports that the service is up, without a key", async () => {
    const response = await setup().inject({ url: "/health" });

    expect(response.json()).toEqual({ status: "ok" });
  });

  it.each([{}, bearer("nope"), bearer("orbita-demo-revogada"), { authorization: "orbita-demo-ana" }])(
    "refuses %j on every /v1 route",
    async (headers) => {
      const app = setup();

      for (const request of [
        { method: "POST", url: "/v1/completions", payload: chat },
        { method: "GET", url: "/v1/budget" },
        { method: "GET", url: "/v1/audit" },
      ] as const) {
        const response = await app.inject({ ...request, headers });

        expect(response.statusCode).toBe(401);
        expect(response.json().error.code).toBe("UNAUTHENTICATED");
      }
    },
  );

  it("answers a completion and shows it in the budget and in the audit", async () => {
    const app = setup();

    const completion = await app.inject({ method: "POST", url: "/v1/completions", headers: ana, payload: chat });
    const budget = await app.inject({ url: "/v1/budget", headers: ana });
    const audit = await app.inject({ url: "/v1/audit?limit=1", headers: ana });

    expect(completion.statusCode).toBe(200);
    expect(completion.json().output).toBe("olá");
    expect(budget.json()).toMatchObject({ currency: "BRL", period: "2026-12", spent: completion.json().cost });
    expect(audit.json().events).toEqual([
      expect.objectContaining({ event: "completed", createdAt: "2026-12-16T12:00:00.000Z", currency: "BRL" }),
    ]);
  });

  it("only lets an admin read the audit", async () => {
    const response = await setup().inject({ url: "/v1/audit", headers: bearer("orbita-demo-bruno") });

    expect(response.statusCode).toBe(403);
  });

  it("explains each invalid field in Portuguese", async () => {
    const app = setup();
    const post = (payload: object, headers: object = {}) =>
      app.inject({ method: "POST", url: "/v1/completions", headers: { ...ana, ...headers }, payload });

    const badHeader = await post(chat, { "idempotency-key": "com espaço" });
    const badBody = await post({ task: "draw", maxOutputTokens: 0 });

    expect(badHeader.json().error.fields).toHaveProperty("idempotency-key");
    expect(badBody.statusCode).toBe(422);
    expect(badBody.json().error.fields).toEqual({
      task: "Use chat, meeting_actions, code_review ou code_fix.",
      input: "Envie o texto do pedido.",
      maxOutputTokens: "Informe um número inteiro de 1 a 2000.",
    });
  });

  it("answers 404 in the same error format", async () => {
    const response = await setup().inject({ url: "/nada" });

    expect(response.json().error.code).toBe("NOT_FOUND");
  });

  it("never repeats sensitive data in responses or logs", async () => {
    const lines: string[] = [];
    const logger = { level: "trace", stream: { write: (line: string) => void lines.push(line) } };
    const failing = {
      generate: async () => {
        throw new Error(`falhou com ${cpf}`);
      },
    };
    const app = setup({ logger, provider: failing });
    app.get("/boom", async () => {
      throw new Error(`falhou com ${cpf}`);
    });
    const headers = { ...ana, "content-type": "application/json" };

    const responses = [];
    for (const payload of [
      JSON.stringify({ task: "chat", input: `CPF ${cpf}` }),
      `{"input": "${cpf}"`,
      JSON.stringify({ task: cpf, input: "x" }),
    ]) {
      responses.push(await app.inject({ method: "POST", url: "/v1/completions", headers, payload }));
    }
    responses.push(await app.inject({ url: "/boom" }));

    expect(responses.map((r) => r.statusCode)).toEqual([502, 422, 422, 500]);
    expect(responses.map((r) => r.body).join()).not.toContain(cpf);
    expect(lines.join()).toContain("unexpected error");
    expect(lines.join()).not.toContain(cpf);
  });
});
