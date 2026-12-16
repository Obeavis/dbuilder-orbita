import { execSync } from "node:child_process";
import type { TestProject } from "vitest/node";

import { seed } from "@/db/seed";
import { createPrismaClient } from "@/repository/prisma-store";

declare module "vitest" {
  export interface ProvidedContext {
    appDatabaseUrl: string;
  }
}

const server = process.env.TEST_DATABASE_SERVER ?? "127.0.0.1:5432";
const adminUrl = (database: string) => `postgresql://orbita:orbita@${server}/${database}`;

// Recria um banco só para os testes, sem tocar no de desenvolvimento.
export default async function setup(project: TestProject) {
  const maintenance = createPrismaClient(adminUrl("orbita"));
  await maintenance.$executeRawUnsafe("DROP DATABASE IF EXISTS orbita_test WITH (FORCE)");
  await maintenance.$executeRawUnsafe("CREATE DATABASE orbita_test");
  await maintenance.$disconnect();

  execSync("prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, ADMIN_DATABASE_URL: adminUrl("orbita_test") },
  });

  const admin = createPrismaClient(adminUrl("orbita_test"));
  // A senha é do usuário no servidor inteiro, então precisa ser a mesma do ambiente de desenvolvimento.
  const password = process.env.APP_DB_PASSWORD ?? "orbita_app";
  await seed(admin, password);
  await admin.$disconnect();

  project.provide("appDatabaseUrl", `postgresql://orbita_app:${password}@${server}/orbita_test`);
}
