import { Coins, TriangleAlert } from "lucide-react";

import { formatMoney } from "@/lib/format";
import type { Budget } from "@/lib/types";

const percentFormat = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

export function BudgetMeter({ budget }: { budget: Budget | null }) {
  if (!budget) {
    return <p className="text-sm text-ink-soft">Não consegui consultar o orçamento. O Gateway está no ar?</p>;
  }

  const share = budget.spent / budget.limit;
  const warning = budget.status === "warning";

  return (
    <div className="flex w-full items-center gap-3 rounded-xl border border-line bg-white px-4 py-2.5 text-sm shadow-sm sm:w-[26rem]">
      <Coins aria-hidden className="size-6 shrink-0 text-navy" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center justify-between gap-2">
          <span>
            {formatMoney(budget.spent, budget.currency)} de {formatMoney(budget.limit, budget.currency)} este mês
          </span>
          <span className="rounded-full bg-lilac px-2 py-0.5 text-xs font-semibold text-violet">
            {percentFormat.format(share)}
          </span>
        </p>
        <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${warning ? "bg-pink" : "bg-violet"}`}
            style={{ width: `${Math.min(100, share * 100)}%` }}
          />
        </div>
        {warning && (
          <p className="mt-1.5 flex items-center gap-2 font-semibold text-pink-dark">
            <TriangleAlert aria-hidden className="size-4 shrink-0" />O orçamento da equipe está no fim.
          </p>
        )}
      </div>
    </div>
  );
}
