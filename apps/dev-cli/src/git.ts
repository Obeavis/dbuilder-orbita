import { execFileSync } from "node:child_process";

const LOCK_FILES = ["pnpm-lock.yaml", "package-lock.json", "yarn.lock"];

export function readStagedDiff(directory: string): string {
  return execFileSync(
    "git",
    [
      // Sem isto, nomes com acento chegam escapados.
      "-c", "core.quotepath=false",
      "diff", "--staged", "--no-color", "--no-ext-diff",
      // A configuração da pessoa pode trocar os prefixos, e a revisão depende deles.
      "--src-prefix=a/", "--dst-prefix=b/",
      "--", ":/", ...LOCK_FILES.map((file) => `:(exclude,glob)**/${file}`),
    ],
    { cwd: directory, encoding: "utf8", maxBuffer: 10 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
  );
}
