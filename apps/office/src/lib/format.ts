import type { Action } from "@/lib/types";

// A moeda vem do Gateway: a tela só formata o que receber.
export function formatMoney(value: number, currency: string, maximumFractionDigits = 2) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency, maximumFractionDigits }).format(value);
}

const LABELS = {
  cpf: ["CPF", "CPFs"],
  email: ["e-mail", "e-mails"],
  secret: ["segredo", "segredos"],
} as const;

export function describeRedactions(redactions: Record<keyof typeof LABELS, number>) {
  return Object.entries(LABELS).flatMap(([kind, [one, many]]) => {
    const count = redactions[kind as keyof typeof LABELS];
    return count ? [`${count} ${count === 1 ? one : many}`] : [];
  });
}

export function formatCost(value: number, currency: string) {
  return value > 0 && value < 0.01 ? `menos de ${formatMoney(0.01, currency)}` : formatMoney(value, currency);
}

const MARKERS = { CPF: "CPF", EMAIL: "E-mail", SECRET: "Senha" };
// O marcador sai junto com a preposição e o nome do dado que o apresentavam.
const MARKER =
  /\s*(?:\b(?:com|para|pelo|de|do|da|no|na|em|ao?)\s+)?(?:\b(?:o|a)\s+)?(?:\b(?:CPF|e-?mail|senha|token)\s+)?\[(CPF|EMAIL|SECRET)\]/gi;

export function hideMarkers(action: string) {
  const hidden = new Set<string>();
  const text = action.replace(MARKER, (_, kind: string) => {
    hidden.add(MARKERS[kind.toUpperCase() as keyof typeof MARKERS]);
    return "";
  });
  return { text: text.trim(), hidden: [...hidden] };
}

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const DAY = 86_400_000;

// Data de calendário em São Paulo, guardada como meia-noite UTC para somar dias sem fuso.
function calendarDate(due: string, now: Date) {
  const [, day, month, year] = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(due) ?? [];
  if (year) {
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    return date.getUTCDate() === Number(day) && date.getUTCMonth() === Number(month) - 1 ? date : null;
  }

  const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now));
  const word = due.toLowerCase().replace(/^(?:a )?próxima /, "").replace(/-feira$/, "");
  if (word === "hoje") return today;
  if (word === "amanhã") return new Date(today.getTime() + DAY);

  const weekday = WEEKDAYS.indexOf(word);
  if (weekday < 0) return null;
  // Sempre o próximo: "até sexta" dito numa sexta é a da semana seguinte.
  return new Date(today.getTime() + (((weekday - today.getUTCDay() + 6) % 7) + 1) * DAY);
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function toPlainText(actions: Action[], now = new Date()) {
  return actions
    .map((action, index) => {
      const { text, hidden } = hideMarkers(action.action);
      return [
        `${index + 1}. ${capitalize(text)}`,
        `   Responsável: ${action.owner}`,
        // Na lista colada vai só a data, sem o dia da semana.
        `   Prazo: ${formatDue(action.due, now).replace(/^[^,]+, (?=\d)/, "")}`,
        // Quem receber a lista precisa saber que falta um dado.
        ...hidden.map((kind) => `   ${kind}: Dado protegido`),
      ].join("\n");
    })
    .join("\n\n");
}

export function formatDue(due: string | null, now = new Date()) {
  if (!due) return "Sem prazo";
  const date = calendarDate(due, now);
  const label = date
    ? new Intl.DateTimeFormat("pt-BR", {
        weekday: "long",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "UTC",
      }).format(date)
    : due;
  return capitalize(label);
}
