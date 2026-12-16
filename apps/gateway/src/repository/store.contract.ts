import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { describe, expect, it } from "vitest";

import { fitsBudget, reservedAmount } from "@/domain/budget";
import { hashApiKey } from "@/repository/api-key";
import type { AuditEvent, ReservationRecord, Store } from "@/repository/store";

const team = "acme-engineering";

function reservation(period: string, overrides: Partial<ReservationRecord> = {}): ReservationRecord {
  return {
    id: randomUUID(),
    requestId: randomUUID(),
    teamId: team,
    userId: "ana",
    period,
    idempotencyKey: null,
    status: "PENDING",
    amount: 100,
    expiresAt: new Date("2099-01-01T00:00:00Z"),
    ...overrides,
  };
}

function auditEvent(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    requestId: randomUUID(),
    createdAt: new Date("2026-12-16T12:00:00Z"),
    teamId: team,
    userId: "ana",
    event: "requested",
    task: "chat",
    model: "orbita-small",
    routingReason: "default",
    inputTokens: 1,
    outputTokens: 0,
    cost: 0,
    currency: "BRL",
    redactions: 0,
    ...overrides,
  };
}

// Cada teste usa um mês diferente, para não herdar gasto de outro no mesmo banco.
export function storeContract(getStore: () => Store) {
  describe("store contract", () => {
    it("finds who owns an API key and ignores unknown ones", async () => {
      const store = getStore();

      await expect(store.findIdentity(hashApiKey("orbita-demo-ana"))).resolves.toEqual({
        tenantId: "acme",
        userId: "ana",
      });
      await expect(store.findIdentity(hashApiKey("nope"))).resolves.toBeNull();
    });

    it("does not accept a revoked API key", async () => {
      await expect(getStore().findIdentity(hashApiKey("orbita-demo-revogada"))).resolves.toBeNull();
    });

    it("does not show a user of another tenant", async () => {
      await getStore().withTenant("globex", async (session) => {
        await expect(session.findUser("ana")).resolves.toBeNull();
      });
    });

    it("adds up what a team spent in a month", async () => {
      const store = getStore();

      await store.withTenant("acme", async (session) => {
        await session.lockBudget(team, "2030-01");
        await session.addSpent(team, "2030-01", 300);
        await session.addSpent(team, "2030-01", 200);
      });

      await store.withTenant("acme", async (session) => {
        await expect(session.getBudget(team, "2030-01")).resolves.toEqual({ limit: 500_000_000, spent: 500 });
      });
    });

    it("finds a reservation by its idempotency key and reuses the row", async () => {
      const store = getStore();
      const key = randomUUID();
      const first = reservation("2030-02", { idempotencyKey: key });

      await store.withTenant("acme", (session) => session.saveReservation(first));
      await store.withTenant("acme", (session) => session.closeReservation(first.requestId, "RELEASED"));
      const retry = { ...first, requestId: randomUUID() };
      await store.withTenant("acme", (session) => session.saveReservation(retry));

      await store.withTenant("acme", async (session) => {
        await expect(session.findReservationByKey("ana", key)).resolves.toEqual(retry);
        await expect(session.pendingReservations(team, "2030-02")).resolves.toHaveLength(1);
      });
    });

    it("undoes everything when the work fails", async () => {
      const store = getStore();
      const event = auditEvent();

      await expect(
        store.withTenant("acme", async (session) => {
          await session.appendAudit(event);
          throw new Error("boom");
        }),
      ).rejects.toThrow("boom");

      await store.withTenant("acme", async (session) => {
        const events = await session.listAudit(200);
        expect(events.map((e) => e.requestId)).not.toContain(event.requestId);
      });
    });

    it("lists the newest audit events first, only for the tenant", async () => {
      const store = getStore();
      const older = auditEvent();
      const newer = auditEvent({ event: "completed", cost: 26_000 });

      await store.withTenant("acme", async (session) => {
        await session.appendAudit(older);
        await session.appendAudit(newer);
      });

      await store.withTenant("acme", async (session) => {
        await expect(session.listAudit(2)).resolves.toEqual([newer, older]);
      });
      await store.withTenant("globex", async (session) => {
        const ids = (await session.listAudit(200)).map((e) => e.requestId);
        expect(ids).not.toContain(newer.requestId);
      });
    });

    it.each([
      { period: "2030-03", rowExists: false },
      { period: "2030-04", rowExists: true },
    ])("lets only one of two simultaneous requests take the last slot (row exists: $rowExists)", async (month) => {
      const store = getStore();
      const now = new Date();
      if (month.rowExists) await store.withTenant("acme", (session) => session.lockBudget(team, month.period));

      const tryToReserve = () =>
        store.withTenant("acme", async (session) => {
          const { spent } = await session.lockBudget(team, month.period);
          const reserved = reservedAmount(await session.pendingReservations(team, month.period), now);
          // Segura a transação aberta para as duas se cruzarem.
          await setTimeout(50);
          if (!fitsBudget({ limit: 150, spent, reserved, estimate: 100 })) return false;
          await session.saveReservation(reservation(month.period));
          return true;
        });

      const results = await Promise.all([tryToReserve(), tryToReserve()]);

      expect(results.sort()).toEqual([false, true]);
    });
  });
}
