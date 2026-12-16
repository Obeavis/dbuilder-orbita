import { loadEvals, runEvals } from "@/evals/run-evals";

const url = process.env.GATEWAY_URL ?? "http://127.0.0.1:3333";
const apiKey = process.env.GATEWAY_API_KEY ?? "orbita-demo-ana";
const percent = (value: number) => `${Math.round(value * 100)}%`;

const { required, quality, passed } = await runEvals(loadEvals(), async (body) => {
  const response = await fetch(`${url}/v1/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
});

console.log("Obrigatórios");
for (const { group, name, failures } of required) {
  console.log(`  ${failures.length ? "FALHOU" : "ok    "}  ${group}: ${name}`);
  for (const failure of failures) console.log(`            ${failure}`);
}

console.log("\nQualidade");
for (const { group, found, correct, minimum, mistakes, passed: ok } of quality) {
  console.log(
    `  ${ok ? "ok    " : "FALHOU"}  ${group}: ${percent(found)} encontrados (mínimo ${percent(minimum.found)}), ` +
      `${percent(correct)} corretos (mínimo ${percent(minimum.correct)})`,
  );
  for (const mistake of mistakes) console.log(`            errou em "${mistake}"`);
}

console.log(passed ? "\nAprovado" : "\nReprovado");
process.exitCode = passed ? 0 : 1;
