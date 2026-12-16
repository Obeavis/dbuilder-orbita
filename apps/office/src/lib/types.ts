export type Budget = { currency: string; limit: number; spent: number; status: "ok" | "warning" };

export type Action = { owner: string; action: string; due: string | null };

export type Result =
  | {
      ok: true;
      actions: Action[];
      cost: number;
      budget: Budget;
      redactions: { cpf: number; email: number; secret: number };
    }
  | { ok: false; message: string; budget?: Budget };
