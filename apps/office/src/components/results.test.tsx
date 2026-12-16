// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BudgetMeter } from "@/components/budget-meter";
import { Results } from "@/components/results";

const budget = { currency: "USD", limit: 10, spent: 9, status: "warning" as const };

describe("office screen", () => {
  afterEach(cleanup);

  it("shows the currency received and warns in words", () => {
    render(<BudgetMeter budget={budget} />);

    expect(screen.getByText(/US\$\s9,00 de US\$\s10,00/)).toBeDefined();
    expect(screen.getByText("O orçamento da equipe está no fim.")).toBeDefined();
  });

  it("replaces the markers with what was protected", () => {
    const actions = [{ owner: "Ana", action: "enviar o contrato para [EMAIL]", due: null }];
    const redactions = { cpf: 0, email: 1, secret: 0 };
    const { container } = render(<Results result={{ ok: true, actions, cost: 0.01, budget, redactions }} />);

    expect(screen.getByText("enviar o contrato")).toBeDefined();
    expect(screen.getByText("E-mail protegido")).toBeDefined();
    expect(container.textContent).not.toContain("[EMAIL]");
  });
});
