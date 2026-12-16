import { describe, expect, it } from "vitest";

import {
  blocksSameKey,
  budgetPeriod,
  budgetStatus,
  fitsBudget,
  reservedAmount,
  type Reservation,
} from "@/domain/budget";

const now = new Date("2026-12-16T12:00:00Z");
const later = new Date("2026-12-16T12:05:00Z");

const reservation = (overrides: Partial<Reservation> = {}): Reservation => ({
  status: "PENDING",
  amount: 100,
  expiresAt: later,
  ...overrides,
});

describe("budgetPeriod", () => {
  it("turns the month at midnight in São Paulo, not in UTC", () => {
    expect(budgetPeriod(new Date("2027-01-01T02:59:59Z"))).toBe("2026-12");
    expect(budgetPeriod(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01");
  });
});

describe("reservations", () => {
  it("counts only pending reservations that have not expired", () => {
    const list = [
      reservation(),
      reservation({ status: "COMPLETED" }),
      reservation({ status: "RELEASED" }),
      reservation({ expiresAt: now }),
    ];

    expect(reservedAmount(list, now)).toBe(100);
  });

  it("lets a key be reused only after a failure or expiration", () => {
    expect(blocksSameKey(reservation(), now)).toBe(true);
    expect(blocksSameKey(reservation({ status: "COMPLETED", expiresAt: now }), now)).toBe(true);
    expect(blocksSameKey(reservation({ status: "RELEASED" }), now)).toBe(false);
    expect(blocksSameKey(reservation(), later)).toBe(false);
  });
});

describe("fitsBudget", () => {
  it("accepts a request that reaches the limit exactly and rejects one micro above", () => {
    const budget = { limit: 1000, spent: 700, reserved: 200 };

    expect(fitsBudget({ ...budget, estimate: 100 })).toBe(true);
    expect(fitsBudget({ ...budget, estimate: 101 })).toBe(false);
  });
});

describe("budgetStatus", () => {
  it("warns from 80% of the limit", () => {
    expect(budgetStatus(799_999, 1_000_000)).toBe("ok");
    expect(budgetStatus(800_000, 1_000_000)).toBe("warning");
  });
});
