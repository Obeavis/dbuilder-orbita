import { join } from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  // O Next registra os argumentos das Server Actions, e a nossa recebe as anotações.
  logging: { serverFunctions: false },
  // Monorepo: os arquivos do build são rastreados a partir da raiz.
  outputFileTracingRoot: join(import.meta.dirname, "../.."),
};

export default config;
