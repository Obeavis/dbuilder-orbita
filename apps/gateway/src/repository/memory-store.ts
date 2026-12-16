import { budgetPeriod } from "@/domain/budget";
import { hashApiKey } from "@/repository/api-key";
import { revokedApiKeys, teams, users } from "@/repository/seed-data";
import type { AuditEvent, ReservationRecord, Store, TenantSession } from "@/repository/store";

type Data = {
  spent: Map<string, number>;
  reservations: (ReservationRecord & { tenantId: string })[];
  audit: (AuditEvent & { tenantId: string })[];
};

export function createMemoryStore(now = new Date()): Store {
  const data: Data = {
    spent: new Map(teams.map((t) => [`${t.id}:${budgetPeriod(now)}`, t.initialSpent])),
    reservations: [],
    audit: [],
  };
  let queue: Promise<unknown> = Promise.resolve();

  function session(tenantId: string): TenantSession {
    const own = <T extends { tenantId: string }>(rows: readonly T[]) => rows.filter((r) => r.tenantId === tenantId);
    const records = () => own(data.reservations).map(({ tenantId: _, ...record }) => record);
    const budget = (teamId: string, period: string) => {
      const team = own(teams).find((t) => t.id === teamId);
      if (!team) throw new Error(`Unknown team: ${teamId}`);
      return { limit: team.monthlyLimit, spent: data.spent.get(`${teamId}:${period}`) ?? 0 };
    };

    return {
      async findUser(userId) {
        const user = own(users).find((u) => u.id === userId);
        return user ? { id: user.id, teamId: user.teamId, name: user.name, role: user.role } : null;
      },
      getBudget: async (teamId, period) => budget(teamId, period),
      lockBudget: async (teamId, period) => budget(teamId, period),
      async addSpent(teamId, period, amount) {
        data.spent.set(`${teamId}:${period}`, budget(teamId, period).spent + amount);
      },
      async pendingReservations(teamId, period) {
        return records().filter((r) => r.teamId === teamId && r.period === period && r.status === "PENDING");
      },
      async findReservationByKey(userId, key) {
        return records().find((r) => r.userId === userId && r.idempotencyKey === key) ?? null;
      },
      async saveReservation(reservation) {
        const index = data.reservations.findIndex((r) => r.id === reservation.id);
        data.reservations[index < 0 ? data.reservations.length : index] = { ...reservation, tenantId };
      },
      async closeReservation(requestId, status) {
        const found = own(data.reservations).find((r) => r.requestId === requestId);
        if (found) found.status = status;
      },
      async appendAudit(event) {
        data.audit.push({ ...event, tenantId });
      },
      async listAudit(limit) {
        return own(data.audit).slice(-limit).reverse().map(({ tenantId: _, ...event }) => event);
      },
    };
  }

  return {
    async findIdentity(apiKeyHash) {
      const keys = [...users.map((u) => ({ ...u, userId: u.id, revoked: false })), ...revokedApiKeys.map((k) => ({ ...k, revoked: true }))];
      const key = keys.find((k) => hashApiKey(k.apiKey) === apiKeyHash);
      return key && !key.revoked ? { tenantId: key.tenantId, userId: key.userId } : null;
    },
    // Uma transação por vez, desfeita se falhar, como o banco faria com a trava.
    withTenant(tenantId, work) {
      const run = queue.then(async () => {
        const snapshot = structuredClone(data);
        try {
          return await work(session(tenantId));
        } catch (error) {
          Object.assign(data, snapshot);
          throw error;
        }
      });
      queue = run.catch(() => {});
      return run;
    },
  };
}
