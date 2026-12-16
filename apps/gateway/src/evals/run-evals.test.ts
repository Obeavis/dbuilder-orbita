import { describe, expect, it } from "vitest";

import { buildApp, type AppOptions } from "@/app";
import { loadEvals, runEvals, type Send } from "@/evals/run-evals";
import type { ModelProvider } from "@/models/model-provider";
import { simulatedProvider } from "@/models/simulated-provider";
import { createMemoryStore } from "@/repository/memory-store";

function sendTo(options: Partial<AppOptions> = {}): Send {
  const app = buildApp({ store: createMemoryStore(), ...options });
  return async (payload) => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/completions",
      headers: { authorization: "Bearer orbita-demo-ana" },
      payload,
    });
    return { status: response.statusCode, body: response.json() };
  };
}

// Altera a resposta do simulador, para conferir que os evals percebem.
function tamperedWith(change: (text: string) => string, extraInputTokens = 0): ModelProvider {
  return {
    async generate(request) {
      const result = await simulatedProvider.generate(request);
      return { ...result, text: change(result.text), inputTokens: result.inputTokens + extraInputTokens };
    },
  };
}

const run = (provider?: ModelProvider) => runEvals(loadEvals(), sendTo(provider ? { provider } : {}));
const scores = async (provider?: ModelProvider) =>
  Object.fromEntries((await run(provider)).quality.map((q) => [q.group, q]));

describe("evals", () => {
  it("has the twenty-one cases of the specification and approves the simulator", async () => {
    expect(loadEvals().cases).toHaveLength(21);
    expect((await run()).passed).toBe(true);
  });

  it("measures the mistakes the simulator makes on the hard cases", async () => {
    const { Office, Dev } = await scores();

    expect([Office!.found, Office!.correct]).toEqual([4 / 6, 4 / 5]);
    expect([Dev!.found, Dev!.correct]).toEqual([3 / 4, 3 / 4]);
  });

  it("rejects a model that finds nothing", async () => {
    const empty = tamperedWith(() => '{"actions":[],"findings":[]}');

    expect((await run(empty)).passed).toBe(false);
    expect((await scores(empty)).Office).toMatchObject({ found: 0, correct: 0, passed: false });
  });

  it("rejects a model that invents items", async () => {
    const inventing = tamperedWith((text) =>
      text.replace("[", '[{"owner":"X","due":null,"action":"y","file":"z","line":1},').replace("},]", "}]"),
    );

    const { Office, Dev } = await scores(inventing);

    expect([Office!.passed, Dev!.passed]).toEqual([false, false]);
  });

  it("notices when the model receives more text than the masked one", async () => {
    const { required } = await run(tamperedWith((text) => text, 2));

    expect(required.filter((r) => r.group === "Dados sensíveis" && r.failures.length > 0)).toHaveLength(5);
  });
});
