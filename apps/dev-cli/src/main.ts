import { createInterface } from "node:readline";

import { fixAgent } from "@/agent";
import { readStagedDiff } from "@/git";
import { EXIT, review } from "@/review";
import { gitWorkspace } from "@/workspace";

// Pelo `pnpm review`, a pasta atual é a do pacote, e INIT_CWD guarda a de quem chamou.
const directory = process.env.INIT_CWD ?? process.cwd();
const options = {
  url: process.env.ORBITA_URL ?? "http://127.0.0.1:3333",
  apiKey: process.env.ORBITA_API_KEY,
  write: (line: string) => console.log(line),
};

async function fix() {
  const terminal = createInterface({ input: process.stdin });
  const answers = terminal[Symbol.asyncIterator]();
  try {
    return await fixAgent({
      ...options,
      workspace: gitWorkspace(directory),
      // Sem resposta, vale o não.
      confirm: async (question) => {
        process.stdout.write(question);
        const answer = await answers.next();
        return !answer.done && answer.value.trim().toLowerCase() === "s";
      },
    });
  } finally {
    terminal.close();
  }
}

try {
  process.exitCode = process.argv.includes("--fix")
    ? await fix()
    : await review({ ...options, diff: readStagedDiff(directory) });
} catch {
  console.log("Não foi possível ler ou alterar o repositório. Rode o comando dentro de um repositório git.");
  process.exitCode = EXIT.notReviewed;
}
