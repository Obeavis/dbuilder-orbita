import { buildApp } from "@/app";

const app = buildApp({ logger: true });

// Fora do Docker fica só na própria máquina, para não expor o Gateway na rede.
await app.listen({
  host: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 3333),
});
