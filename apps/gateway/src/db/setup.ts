import { seed } from "@/db/seed";
import { createPrismaClient } from "@/repository/prisma-store";

const admin = createPrismaClient(
  process.env.ADMIN_DATABASE_URL ?? "postgresql://orbita:orbita@127.0.0.1:5432/orbita",
);

await seed(admin, process.env.APP_DB_PASSWORD ?? "orbita_app");
await admin.$disconnect();
