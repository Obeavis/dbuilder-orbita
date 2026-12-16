import { budgetPeriod, budgetStatus } from "@/domain/budget";
import { AppError, unauthenticated } from "@/domain/errors";
import { CURRENCY, toCurrencyUnits } from "@/domain/pricing";
import type { Identity, Store } from "@/repository/store";

export function getTeamBudget(store: Store, identity: Identity, now: Date) {
  return store.withTenant(identity.tenantId, async (session) => {
    const user = await session.findUser(identity.userId);
    if (!user) throw unauthenticated();

    const period = budgetPeriod(now);
    const { limit, spent } = await session.getBudget(user.teamId, period);
    return {
      currency: CURRENCY,
      period,
      limit: toCurrencyUnits(limit),
      spent: toCurrencyUnits(spent),
      status: budgetStatus(spent, limit),
    };
  });
}

export function listAuditEvents(store: Store, identity: Identity, limit: number) {
  return store.withTenant(identity.tenantId, async (session) => {
    const user = await session.findUser(identity.userId);
    if (!user) throw unauthenticated();
    if (user.role !== "admin") {
      throw new AppError(403, "FORBIDDEN", "Só administradores podem ver a auditoria.");
    }

    const events = await session.listAudit(limit);
    return { events: events.map((event) => ({ ...event, cost: toCurrencyUnits(event.cost) })) };
  });
}
