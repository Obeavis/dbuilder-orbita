import { budgetPeriod } from "@/domain/budget";
import type { PrismaClient } from "@/generated/prisma/client";
import { hashApiKey } from "@/repository/api-key";
import { revokedApiKeys, tenants, teams, users } from "@/repository/seed-data";

// Só cria o que falta, para reiniciar o ambiente sem apagar o que já foi gasto.
export async function seed(admin: PrismaClient, appPassword: string) {
  await admin.$executeRawUnsafe(`ALTER ROLE orbita_app LOGIN PASSWORD '${appPassword.replaceAll("'", "''")}'`);

  await admin.tenant.createMany({ data: tenants, skipDuplicates: true });
  await admin.team.createMany({
    data: teams.map(({ initialSpent: _, ...team }) => team),
    skipDuplicates: true,
  });
  await admin.user.createMany({
    data: users.map(({ apiKey: _, ...user }) => user),
    skipDuplicates: true,
  });
  await admin.apiKey.createMany({
    data: users.map((u) => ({ hash: hashApiKey(u.apiKey), tenantId: u.tenantId, userId: u.id })),
    skipDuplicates: true,
  });
  await admin.apiKey.createMany({
    data: revokedApiKeys.map((k) => ({
      hash: hashApiKey(k.apiKey),
      tenantId: k.tenantId,
      userId: k.userId,
      revokedAt: new Date(),
    })),
    skipDuplicates: true,
  });
  await admin.budget.createMany({
    data: teams.map((t) => ({
      tenantId: t.tenantId,
      teamId: t.id,
      period: budgetPeriod(new Date()),
      spent: t.initialSpent,
    })),
    skipDuplicates: true,
  });
}
