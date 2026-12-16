import { afterEach, describe, expect, it, vi } from "vitest";

import { getBudget, meetingActions } from "@/lib/gateway";

const budget = { currency: "BRL", limit: 500, spent: 1, status: "ok" };
const NOTES = "Ana vai ligar para o cliente de CPF 123.456.789-09.";

function respond(status: number, body: unknown = {}) {
  const fetchMock = vi.fn(async (url: string) =>
    url.endsWith("/v1/budget") ? Response.json(budget) : Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const generate = () => meetingActions("chave", NOTES, "pedido-1");

describe("gateway client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the actions with cost and budget", async () => {
    const fetchMock = respond(200, {
      output: JSON.stringify({ actions: [{ owner: "Ana", action: "ligar", due: null }] }),
      currency: "USD",
      cost: 0.02,
      budget: { limit: 500, spent: 1, status: "ok" },
      redactions: { cpf: 1, email: 0, secret: 0 },
    });

    const result = await generate();

    expect(result).toMatchObject({ ok: true, cost: 0.02, budget: { currency: "USD" } });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:3333/v1/completions",
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: "Bearer chave", "idempotency-key": "pedido-1" }),
      }),
    );
  });

  it.each([402, 502])("says nothing was charged on %i", async (status) => {
    respond(status);

    expect(await generate()).toMatchObject({ ok: false, message: expect.stringContaining("Nada foi cobrado") });
  });

  it.each([401, 409, 422, 500])("does not promise anything about charging on %i", async (status) => {
    respond(status);
    const result = await generate();

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("cobrado");
  });

  it("does not repeat the notes when the request or the answer breaks", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error(NOTES)));
    const offline = await generate();
    respond(200, { output: NOTES });
    const broken = await generate();

    for (const result of [offline, broken]) {
      expect(result.ok).toBe(false);
      expect(JSON.stringify(result)).not.toContain("123.456.789-09");
      expect(JSON.stringify(result)).not.toContain("cobrado");
    }
  });

  it("has no budget to show when the Gateway is down", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    expect(await getBudget("chave")).toBeNull();
  });
});
