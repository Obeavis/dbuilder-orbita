import { buildApp } from "@/app";
import { createPrismaClient, createPrismaStore } from "@/repository/prisma-store";

const client = createPrismaClient(
  process.env.DATABASE_URL ?? "postgresql://orbita_app:orbita_app@127.0.0.1:5432/orbita",
);
const app = buildApp({ store: createPrismaStore(client), logger: true });

// Fora do Docker fica só na própria máquina, para não expor o Gateway na rede.
await app.listen({
  host: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 3333),
});
