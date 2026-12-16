import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    // Roda contra o Docker Compose; a porta pode ser trocada por CYPRESS_BASE_URL.
    baseUrl: "http://localhost:3000",
    supportFile: false,
  },
  video: false,
});
