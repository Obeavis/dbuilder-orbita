import { afterAll, describe, expect, inject, it } from "vitest";

import { createPrismaClient, createPrismaStore } from "@/repository/prisma-store";
import { storeContract } from "@/repository/store.contract";

const client = createPrismaClient(inject("appDatabaseUrl"));
const store = createPrismaStore(client);

afterAll(() => client.$disconnect());

storeContract(() => store);

describe("database protections", () => {
  const asGlobex = <T>(sql: string) =>
    client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', 'globex', true)`;
      return tx.$queryRawUnsafe<T>(sql);
    });

  it("hides other tenants even from a query without a filter", async () => {
    const rows = await asGlobex<{ id: string }[]>("SELECT id FROM users");

    expect(rows.map((r) => r.id)).toEqual(["diego"]);
  });

  it("shows nothing when no tenant is set", async () => {
    await expect(client.$queryRaw`SELECT id FROM users`).resolves.toEqual([]);
  });

  it("refuses to write a row for another tenant", async () => {
    await expect(
      asGlobex("INSERT INTO budgets (tenant_id, team_id, period) VALUES ('acme', 'acme-engineering', '2031-01')"),
    ).rejects.toThrow(/row-level security/);
  });

  it.each(["UPDATE audit_events SET cost = 0", "DELETE FROM audit_events"])(
    "does not allow %s",
    async (sql) => {
      await expect(asGlobex(sql)).rejects.toThrow(/permission denied/);
    },
  );
});
