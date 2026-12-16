import { readStagedDiff } from "@/git";
import { EXIT, review } from "@/review";

// Pelo `pnpm review`, a pasta atual é a do pacote, e INIT_CWD guarda a de quem chamou.
const directory = process.env.INIT_CWD ?? process.cwd();

let diff: string | null = null;
try {
  diff = readStagedDiff(directory);
} catch {
  console.log("Não foi possível ler o git diff. Rode o comando dentro de um repositório.");
}

process.exitCode =
  diff === null
    ? EXIT.notReviewed
    : await review({
        diff,
        url: process.env.ORBITA_URL ?? "http://127.0.0.1:3333",
        apiKey: process.env.ORBITA_API_KEY,
        write: (line) => console.log(line),
      });
