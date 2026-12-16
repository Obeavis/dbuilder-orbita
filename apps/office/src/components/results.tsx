import { Calendar, Check, Copy, ListChecks, ShieldCheck, User } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";

import { IconTile } from "@/components/icon-tile";
import { describeRedactions, formatCost, formatDue, hideMarkers, toPlainText } from "@/lib/format";
import type { Result } from "@/lib/types";

type Success = Extract<Result, { ok: true }>;

const list = new Intl.ListFormat("pt-BR");

export function Results({ result }: { result: Success }) {
  const [copied, setCopied] = useState(false);
  const { budget, cost } = result;
  const actions = result.actions.map((action) => ({ ...action, ...hideMarkers(action.action) }));
  const redactions = describeRedactions(result.redactions);
  const total = Object.values(result.redactions).reduce((sum, count) => sum + count, 0);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    await navigator.clipboard.writeText(toPlainText(result.actions));
    setCopied(true);
  }

  return (
    <>
      <header className="flex items-center gap-3">
        <IconTile icon={ListChecks} />
        <div>
          <h2 id="actions-title" className="font-display text-xl font-semibold">
            Ações identificadas
          </h2>
          <p className="text-sm text-ink-soft">
            {actions.length} {actions.length === 1 ? "tarefa encontrada" : "tarefas encontradas"} · Custo:{" "}
            {formatCost(cost, budget.currency)}
          </p>
        </div>
      </header>

      {total > 0 && (
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-safe-bg px-4 py-3 text-safe">
          <ShieldCheck aria-hidden className="size-7 shrink-0" />
          <div>
            <p className="font-semibold">Dados protegidos</p>
            <p className="text-sm">
              {list.format(redactions)} {total === 1 ? "foi mascarado" : "foram mascarados"} antes do processamento pela
              IA.
            </p>
          </div>
        </div>
      )}

      {actions.length === 0 ? (
        <p className="mt-3 rounded-lg bg-canvas p-3">
          Não encontrei ações. Tente frases como “Ana vai enviar o relatório até sexta”.
        </p>
      ) : (
        <>
          <ol className="mt-3 space-y-3">
            {actions.map((action, index) => (
              <motion.li
                key={`${index}-${action.action}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, delay: index * 0.07, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-4 transition-colors duration-200 hover:border-violet"
              >
                <span aria-hidden className="rounded-lg bg-lilac px-2.5 py-2 text-sm font-semibold text-violet">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1 border-l-4 border-violet pl-3 wrap-break-word">
                  <p className="font-semibold first-letter:uppercase">{action.text}</p>
                  <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-soft">
                    <span className="flex items-center gap-1.5">
                      <User aria-hidden className="size-4" />
                      <span className="sr-only">Responsável:</span>
                      {action.owner}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Calendar aria-hidden className="size-4" />
                      <span className="sr-only">Prazo:</span>
                      {formatDue(action.due)}
                    </span>
                  </p>
                </div>
                {action.hidden.map((kind) => (
                  <span
                    key={kind}
                    className="flex items-center gap-1.5 rounded-full bg-safe-bg px-3 py-1 text-sm font-medium text-safe"
                  >
                    <ShieldCheck aria-hidden className="size-4" />
                    {kind} protegido
                  </span>
                ))}
              </motion.li>
            ))}
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={copy}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-navy px-5 font-semibold transition hover:bg-navy hover:text-white active:scale-97"
            >
              {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
              <span aria-live="polite">{copied ? "Copiado!" : "Copiar ações"}</span>
            </button>
            <p className="text-sm text-ink-soft">Confira antes de enviar.</p>
          </div>
        </>
      )}
    </>
  );
}
