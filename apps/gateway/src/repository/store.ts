import type { Reservation, ReservationStatus } from "@/domain/budget";

export type Role = "member" | "admin";
export type AuditEventType = "requested" | "completed" | "failed" | "blocked";

export type Identity = { tenantId: string; userId: string };
export type User = { id: string; teamId: string; name: string; role: Role };
export type TeamBudget = { limit: number; spent: number };

export type ReservationRecord = Reservation & {
  id: string;
  requestId: string;
  teamId: string;
  userId: string;
  period: string;
  idempotencyKey: string | null;
};

export type AuditEvent = {
  requestId: string;
  createdAt: Date;
  teamId: string;
  userId: string;
  event: AuditEventType;
  task: string;
  model: string;
  routingReason: string;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  currency: string;
  redactions: number;
};

// Tudo o que é feito aqui dentro acontece em uma transação e só enxerga um cliente.
export interface TenantSession {
  findUser(userId: string): Promise<User | null>;
  getBudget(teamId: string, period: string): Promise<TeamBudget>;
  lockBudget(teamId: string, period: string): Promise<TeamBudget>;
  addSpent(teamId: string, period: string, amount: number): Promise<void>;
  pendingReservations(teamId: string, period: string): Promise<ReservationRecord[]>;
  findReservationByKey(userId: string, key: string): Promise<ReservationRecord | null>;
  saveReservation(reservation: ReservationRecord): Promise<void>;
  closeReservation(requestId: string, status: ReservationStatus): Promise<void>;
  appendAudit(event: AuditEvent): Promise<void>;
  listAudit(limit: number): Promise<AuditEvent[]>;
}

export interface Store {
  findIdentity(apiKeyHash: string): Promise<Identity | null>;
  withTenant<T>(tenantId: string, work: (session: TenantSession) => Promise<T>): Promise<T>;
}
