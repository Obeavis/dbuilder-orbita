import { describe, expect, it, vi } from "vitest";

import { formatMoney, review, type ReviewOptions } from "@/review";

const answer = {
  model: "orbita-large",
  output: JSON.stringify({
    findings: [{ file: "src/a.ts", line: 2, severity: "high", message: "Segredo escrito no código." }],
  }),
  currency: "BRL",
  cost: 0.45,
  budget: { status: "warning", limit: 500, spent: 450 },
  redactions: { cpf: 0, email: 0, secret: 1 },
};

async function run(options: Partial<ReviewOptions> = {}, status = 200, body: unknown = answer) {
  const lines: string[] = [];
  const send = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  const code = await review({
    diff: '+const password = "nao-imprimir";',
    url: "http://gateway.test",
    apiKey: "key",
    write: (line) => lines.push(line),
    send,
    ...options,
  });
  return { code, send, output: lines.join("\n") };
}

describe("review", () => {
  it("shows findings, cost and budget, and fails on a high severity one", async () => {
    const { code, output, send } = await run();

    expect(code).toBe(1);
    expect(output).toContain("ALTA  src/a.ts:2  Segredo escrito no código.");
    expect(output).toMatch(/custo R\$\s0,45/);
    expect(output).toContain("80% ou mais");
    expect(send).toHaveBeenCalledWith(
      "http://gateway.test/v1/completions",
      expect.objectContaining({ headers: expect.objectContaining({ authorization: "Bearer key" }) }),
    );
  });

  it("passes when nothing serious is found", async () => {
    const { code, output } = await run({}, 200, { ...answer, output: '{"findings":[]}' });

    expect(code).toBe(0);
    expect(output).toContain("Nenhum problema encontrado.");
  });

  it("does not call the Gateway when nothing is staged", async () => {
    const { code, send } = await run({ diff: "" });

    expect(code).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["has no key", { apiKey: undefined }, "ORBITA_API_KEY"],
    ["is too big", { diff: "a".repeat(50_001) }, "commit menor"],
  ])("does not send a diff that %s", async (_, options, message) => {
    const { code, send, output } = await run(options);

    expect(code).toBe(2);
    expect(send).not.toHaveBeenCalled();
    expect(output).toContain(message);
  });

  it.each([
    ["refuses", 402, { error: { message: "O orçamento não cobre este pedido." } }, "orçamento não cobre"],
    ["answers something else", 200, { hello: "world" }, "formato inesperado"],
  ])("explains when the Gateway %s, without printing the diff", async (_, status, body, message) => {
    const { code, output } = await run({}, status, body);

    expect(code).toBe(2);
    expect(output).toContain(message);
    expect(output).not.toContain("nao-imprimir");
  });

  it("explains when the Gateway is unreachable", async () => {
    const { code, output } = await run({ send: vi.fn(async () => Promise.reject(new Error("refused"))) });

    expect(code).toBe(2);
    expect(output).toContain("Não foi possível falar com o Gateway");
  });

  it("removes terminal control characters from what it prints", async () => {
    const output = JSON.stringify({ findings: [{ file: "a\u001b[2J", line: 1, severity: "low", message: "x\u0007" }] });

    expect((await run({}, 200, { ...answer, output })).output).toContain("BAIXA  a[2J:1  x");
  });
});

describe("formatMoney", () => {
  it("formats whatever currency the Gateway sends", () => {
    expect(formatMoney(0.03, "BRL")).toMatch(/^R\$\s0,03$/);
    expect(formatMoney(0.03, "USD")).toMatch(/^US\$\s0,03$/);
  });
});
