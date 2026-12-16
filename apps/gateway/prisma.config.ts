import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.ADMIN_DATABASE_URL ?? "postgresql://orbita:orbita@127.0.0.1:5432/orbita",
  },
});
