import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import type { ReservationRecord, Store, TenantSession } from "@/repository/store";

export function createPrismaClient(connectionString: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

function toRecord(row: Prisma.ReservationGetPayload<object>): ReservationRecord {
  const { tenantId: _, amount, ...rest } = row;
  return { ...rest, amount: Number(amount) };
}

function session(tx: Prisma.TransactionClient, tenantId: string): TenantSession {
  async function getBudget(teamId: string, period: string) {
    const team = await tx.team.findFirstOrThrow({ where: { id: teamId, tenantId } });
    const budget = await tx.budget.findFirst({ where: { teamId, period, tenantId } });
    return { limit: Number(team.monthlyLimit), spent: Number(budget?.spent ?? 0) };
  }

  return {
    async findUser(userId) {
      const user = await tx.user.findFirst({ where: { id: userId, tenantId } });
      return user ? { id: user.id, teamId: user.teamId, name: user.name, role: user.role } : null;
    },
    getBudget,
    async lockBudget(teamId, period) {
      // No primeiro pedido do mês a linha ainda não existe, e sem ela não há o que travar.
      await tx.budget.createMany({ data: [{ tenantId, teamId, period }], skipDuplicates: true });
      await tx.$queryRaw`SELECT 1 FROM budgets WHERE team_id = ${teamId} AND period = ${period} FOR UPDATE`;
      return getBudget(teamId, period);
    },
    async addSpent(teamId, period, amount) {
      await tx.budget.updateMany({
        where: { teamId, period, tenantId },
        data: { spent: { increment: amount } },
      });
    },
    async pendingReservations(teamId, period) {
      const rows = await tx.reservation.findMany({ where: { tenantId, teamId, period, status: "PENDING" } });
      return rows.map(toRecord);
    },
    async findReservationByKey(userId, key) {
      const row = await tx.reservation.findFirst({ where: { tenantId, userId, idempotencyKey: key } });
      return row ? toRecord(row) : null;
    },
    async saveReservation(reservation) {
      await tx.reservation.upsert({
        where: { id: reservation.id },
        create: { ...reservation, tenantId },
        update: { ...reservation },
      });
    },
    async closeReservation(requestId, status) {
      await tx.reservation.updateMany({ where: { requestId, tenantId }, data: { status } });
    },
    async appendAudit(event) {
      await tx.auditEvent.create({ data: { ...event, tenantId } });
    },
    async listAudit(limit) {
      const rows = await tx.auditEvent.findMany({ where: { tenantId }, orderBy: { sequence: "desc" }, take: limit });
      return rows.map(({ sequence: _, tenantId: __, cost, ...event }) => ({ ...event, cost: Number(cost) }));
    },
  };
}

export function createPrismaStore(client: PrismaClient): Store {
  return {
    async findIdentity(apiKeyHash) {
      const key = await client.apiKey.findFirst({ where: { hash: apiKeyHash, revokedAt: null } });
      return key ? { tenantId: key.tenantId, userId: key.userId } : null;
    },
    withTenant(tenantId, work) {
      return client.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
        return work(session(tx, tenantId));
      });
    },
  };
}
