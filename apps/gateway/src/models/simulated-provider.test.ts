import { describe, expect, it } from "vitest";

import { extractActions, reviewDiff, simulatedProvider, suggestFix } from "@/models/simulated-provider";

const diff = [
  "diff --git a/src/pay.ts b/src/pay.ts",
  "--- a/src/pay.ts",
  "+++ b/src/pay.ts",
  "@@ -10,3 +10,4 @@ export function pay() {",
  " const total = 1;",
  "-  console.log(total);",
  '+const key = "[SECRET]";',
  "+const data = response as any;",
  " return total;",
].join("\n");

describe("extractActions", () => {
  it("reads owner, action and due date from meeting notes", () => {
    const notes = "Ana vai enviar o relatório até 18/12/2026.\n- Bruno Lima vai revisar o contrato; o resto fica igual";

    expect(extractActions(notes)).toEqual([
      { owner: "Ana", action: "enviar o relatório", due: "18/12/2026" },
      { owner: "Bruno Lima", action: "revisar o contrato", due: null },
    ]);
  });
});

describe("reviewDiff", () => {
  it("reports problems on added lines, with the line number of the new file", () => {
    expect(reviewDiff(diff)).toEqual([
      expect.objectContaining({ file: "src/pay.ts", line: 11, severity: "high" }),
      expect.objectContaining({ file: "src/pay.ts", line: 12, severity: "medium" }),
    ]);
  });

  it("has nothing to say about a clean diff", () => {
    expect(reviewDiff("+++ b/a.ts\n@@ -1 +1 @@\n+const total = 1;")).toEqual([]);
  });
});

describe("suggestFix", () => {
  it.each([
    ['  const password = "[SECRET]";', "  const password = process.env.PASSWORD;"],
    ["  apiKey: '[SECRET]',", "  apiKey: process.env.API_KEY,"],
    ["  console.log(user);", ""],
    ["const data = response as any;", "const data = response as unknown;"],
  ])("fixes %s", (line, expected) => {
    expect(suggestFix(line)).toBe(expected);
  });

  it("admits when it does not know the fix", () => {
    expect(suggestFix("// TODO: validar")).toBeNull();
    expect(suggestFix("if (a) console.log(a);")).toBeNull();
  });
});

describe("simulatedProvider", () => {
  const request = { model: "orbita-small", input: "a".repeat(100) } as const;

  it("echoes chat input up to the output limit", async () => {
    const result = await simulatedProvider.generate({ ...request, task: "chat", maxOutputTokens: 5 });

    expect(result).toEqual({ text: "a".repeat(20), inputTokens: 25, outputTokens: 5 });
  });

  it("keeps the JSON valid when the limit is too small for every item", async () => {
    const input = "Ana vai ligar. Bruno vai escrever.";
    const result = await simulatedProvider.generate({ ...request, input, task: "meeting_actions", maxOutputTokens: 20 });

    expect(JSON.parse(result.text).actions).toHaveLength(1);
  });

  it.each(["chat", "meeting_actions", "code_review", "code_fix"] as const)(
    "never goes over the output limit on %s",
    async (task) => {
      const input = "Uso de any desliga a checagem de tipos.\nconst a: any = 1;";

      for (const maxOutputTokens of [1, 4, 5]) {
        const result = await simulatedProvider.generate({ ...request, input, task, maxOutputTokens });

        expect(result.outputTokens).toBeLessThanOrEqual(maxOutputTokens);
      }
    },
  );
});
