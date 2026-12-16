import { join } from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  // Monorepo: os arquivos do build são rastreados a partir da raiz.
  outputFileTracingRoot: join(import.meta.dirname, "../.."),
};

export default config;
