export const WARNING_PERCENT = 80;
export const RESERVATION_TTL_MS = 5 * 60 * 1000;

export type ReservationStatus = "PENDING" | "COMPLETED" | "RELEASED";
export type Reservation = { status: ReservationStatus; amount: number; expiresAt: Date };

const periodFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
});

export function budgetPeriod(date: Date): string {
  return periodFormat.format(date);
}

export function isActive(reservation: Reservation, now: Date): boolean {
  return reservation.status === "PENDING" && now < reservation.expiresAt;
}

// Pedido que falhou ou expirou não foi cobrado, então a mesma chave pode tentar de novo.
export function blocksSameKey(reservation: Reservation, now: Date): boolean {
  return reservation.status === "COMPLETED" || isActive(reservation, now);
}

export function reservedAmount(reservations: Reservation[], now: Date): number {
  return reservations.filter((r) => isActive(r, now)).reduce((total, r) => total + r.amount, 0);
}

export function fitsBudget(budget: {
  limit: number;
  spent: number;
  reserved: number;
  estimate: number;
}): boolean {
  return budget.spent + budget.reserved + budget.estimate <= budget.limit;
}

export function budgetStatus(spent: number, limit: number): "ok" | "warning" {
  return spent * 100 >= limit * WARNING_PERCENT ? "warning" : "ok";
}
