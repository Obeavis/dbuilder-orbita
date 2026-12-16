"use client";

import { FileText, ListChecks, LoaderCircle, LockKeyhole, NotebookPen, ShieldCheck, Sparkles } from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import { useState, useTransition, type FormEvent } from "react";

import { generateActions } from "@/app/actions";
import { BudgetMeter } from "@/components/budget-meter";
import { Header, type PublicUser } from "@/components/header";
import { IconTile } from "@/components/icon-tile";
import { Results } from "@/components/results";
import type { Budget, Result } from "@/lib/types";

const EXAMPLE = [
  "Reunião de lançamento.",
  "Ana vai enviar o relatório para joao@acme.com até 18/12/2026.",
  "Bruno vai revisar o contrato até sexta.",
  "Carla vai marcar a próxima conversa.",
].join("\n");

const enter = (delay: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.32, delay, ease: [0.22, 1, 0.36, 1] as const },
});

const CARD = "rounded-xl border border-line bg-white p-5 shadow-sm";

type Props = { userId: string; users: PublicUser[]; initialBudget: Budget | null };

export function Workspace({ userId, users, initialBudget }: Props) {
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [round, setRound] = useState(0);
  const [pending, startTransition] = useTransition();
  const budget = result?.budget ?? initialBudget;

  function submit(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const answer = await generateActions(notes, crypto.randomUUID()).catch(
        (): Result => ({ ok: false, message: "Não consegui falar com o servidor. Tente de novo." }),
      );
      startTransition(() => {
        setResult(answer);
        setRound((value) => value + 1);
      });
    });
  }

  return (
    <MotionConfig reducedMotion="user">
      <div>
        <Header userId={userId} users={users} />

        <main className="w-full px-4 py-5 sm:px-8 lg:px-12">
          <motion.div {...enter(0)} className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <IconTile icon={NotebookPen} />
              <div>
                <h1 className="font-display text-2xl font-semibold">Ações da reunião</h1>
                <p className="text-sm text-ink-soft">
                  Cole as anotações da reunião e receba as tarefas, com responsável e prazo.
                </p>
              </div>
            </div>
            <BudgetMeter budget={budget} />
          </motion.div>

          <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]">
            <motion.form {...enter(0.07)} onSubmit={submit} className={CARD}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="notes" className="font-semibold">
                  Anotações
                </label>
                <button
                  type="button"
                  onClick={() => setNotes(EXAMPLE)}
                  className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-violet underline-offset-4 hover:underline"
                >
                  <FileText aria-hidden className="size-4" />
                  Usar um exemplo
                </button>
              </div>
              <textarea
                id="notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                                maxLength={50_000}
                required
                placeholder="Cole aqui o que foi combinado na reunião."
                className="mt-1 block h-72 w-full resize-y rounded-lg border border-line bg-white p-3 placeholder:text-ink-soft"
              />
              <p className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
                <ShieldCheck aria-hidden className="size-4 shrink-0" />
                CPF, e-mail e senhas são identificados e mascarados antes do processamento.
              </p>
              <button
                type="submit"
                disabled={pending}
                className="mt-3 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-pink px-5 font-semibold text-white transition hover:bg-pink-dark active:scale-97 disabled:cursor-wait disabled:opacity-70 sm:w-auto"
              >
                {pending ? (
                  <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Sparkles aria-hidden className="size-4" />
                )}
                {pending ? "Gerando…" : "Gerar ações"}
              </button>
            </motion.form>

            <motion.section {...enter(0.14)} aria-labelledby="actions-title" aria-busy={pending} className={CARD}>
              <div aria-live="polite">
                {pending || !result?.ok ? (
                  <header className="flex items-center gap-3">
                    <IconTile icon={ListChecks} />
                    <div>
                      <h2 id="actions-title" className="font-display text-xl font-semibold">
                        Ações identificadas
                      </h2>
                      <p className="text-sm text-ink-soft">
                        {pending ? "Analisando as anotações…" : "A lista aparece aqui, com responsável e prazo."}
                      </p>
                    </div>
                  </header>
                ) : (
                  <Results key={round} result={result} />
                )}
              </div>
              {!pending && result && !result.ok && (
                <p role="alert" className="mt-3 flex gap-3 rounded-lg border border-pink p-4 font-medium">
                  <LockKeyhole aria-hidden className="mt-0.5 size-5 shrink-0 text-pink-dark" />
                  {result.message}
                </p>
              )}
            </motion.section>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
