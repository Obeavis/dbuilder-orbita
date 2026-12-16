import { describe, expect, it } from "vitest";

import { formatCost, formatDue, formatMoney, hideMarkers, toPlainText } from "@/lib/format";

const space = (text: string) => text.replace(/\u00a0/g, " ");

describe("format", () => {
  it("shows the currency it receives", () => {
    expect(space(formatMoney(12.5, "BRL"))).toBe("R$ 12,50");
    expect(space(formatMoney(12.5, "USD"))).toBe("US$ 12,50");
  });

  it("does not show a real cost as zero", () => {
    expect(space(formatCost(0.0149, "BRL"))).toBe("R$ 0,01");
    expect(space(formatCost(0.002, "BRL"))).toBe("menos de R$ 0,01");
  });

  it("removes the markers from a task and says what was protected", () => {
    expect(hideMarkers("cadastrar o cliente com CPF [CPF]")).toEqual({ text: "cadastrar o cliente", hidden: ["CPF"] });
    expect(hideMarkers("enviar o contrato para [EMAIL]")).toEqual({ text: "enviar o contrato", hidden: ["E-mail"] });
    expect(hideMarkers("ligar para [EMAIL] sobre o prazo")).toEqual({ text: "ligar sobre o prazo", hidden: ["E-mail"] });
    expect(hideMarkers("revisar o contrato")).toEqual({ text: "revisar o contrato", hidden: [] });
  });

  // Quarta-feira, 16/12/2026, em São Paulo.
  const today = new Date("2026-12-16T12:00:00-03:00");

  it("turns a relative due date into a calendar date", () => {
    expect(formatDue("sexta", today)).toBe("Sexta-feira, 18/12/2026");
    expect(formatDue("próxima segunda-feira", today)).toBe("Segunda-feira, 21/12/2026");
    expect(formatDue("quarta", today)).toBe("Quarta-feira, 23/12/2026");
    expect(formatDue("amanhã", today)).toBe("Quinta-feira, 17/12/2026");
    expect(formatDue("hoje", new Date("2026-12-17T01:00:00Z"))).toBe("Quarta-feira, 16/12/2026");
  });

  it("keeps what it cannot calculate", () => {
    expect(formatDue("18/12/2026", today)).toBe("Sexta-feira, 18/12/2026");
    expect(formatDue("fim do mês", today)).toBe("Fim do mês");
    expect(formatDue("31/02/2026", today)).toBe("31/02/2026");
    expect(formatDue(null, today)).toBe("Sem prazo");
  });

  it("writes the list to be pasted in a message", () => {
    const actions = [
      { owner: "Ana", action: "cadastrar o cliente com CPF [CPF]", due: "sexta" },
      { owner: "Bruno", action: "revisar o contrato", due: null },
    ];

    expect(toPlainText(actions, today)).toBe(
      [
        "1. Cadastrar o cliente",
        "   Responsável: Ana",
        "   Prazo: 18/12/2026",
        "   CPF: Dado protegido",
        "",
        "2. Revisar o contrato",
        "   Responsável: Bruno",
        "   Prazo: Sem prazo",
      ].join("\n"),
    );
  });
});
