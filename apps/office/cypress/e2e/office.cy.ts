const NOTES = [
  "Ana vai cadastrar o cliente com CPF 123.456.789-09 até 18/12/2026.",
  "Bruno vai enviar o contrato para maria.souza@empresa.com.br até 18/12/2026.",
].join("\n");

const COPIED = [
  "1. Cadastrar o cliente",
  "   Responsável: Ana",
  "   Prazo: 18/12/2026",
  "   CPF: Dado protegido",
  "",
  "2. Enviar o contrato",
  "   Responsável: Bruno",
  "   Prazo: 18/12/2026",
  "   E-mail: Dado protegido",
].join("\n");

const results = () => cy.get('section[aria-labelledby="actions-title"]');

describe("Office", () => {
  beforeEach(() => cy.visit("/"));

  it("turns notes into actions without showing the protected data, and copies the list", () => {
    // Sem a permissão, o navegador recusa a leitura da área de transferência.
    cy.wrap(
      Cypress.automation("remote:debugger:protocol", {
        command: "Browser.grantPermissions",
        params: { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"], origin: Cypress.config("baseUrl") },
      }),
    );

    cy.get("textarea").type(NOTES, { delay: 0 });
    cy.contains("button", "Gerar ações").click();

    results().should("contain", "CPF protegido").and("contain", "E-mail protegido");
    results().should("not.contain", "[CPF]").and("not.contain", "123.456.789-09").and("not.contain", "maria.souza");

    cy.contains("button", "Copiar ações").click();
    cy.contains("button", "Copiado!");
    cy.window()
      .then((window) => window.navigator.clipboard.readText())
      .then((text) => expect(text.replace(/\r/g, "")).to.equal(COPIED));
  });

  it("keeps the text when the budget does not cover the request", () => {
    cy.get("select").select("carla");
    cy.contains("de R$ 1,00 este mês");

    // Texto longo vai para o modelo grande, que não cabe no saldo da equipe da Carla.
    const long = "Ana vai revisar o contrato. ".repeat(200);
    cy.get("textarea").invoke("val", long).trigger("input");
    cy.get("textarea").type(" ", { delay: 0 });
    cy.contains("button", "Gerar ações").click();

    cy.get('[role="alert"]').should("contain", "Nada foi cobrado");
    cy.get("textarea").should("have.value", `${long} `);
  });

  it("never sends the API key to the browser", () => {
    const bodies: string[] = [];
    cy.intercept("**", (request) => {
      request.on("response", (response) => {
        bodies.push(String(response.body));
      });
    });
    cy.reload();
    cy.contains("button", "Usar um exemplo").click();
    cy.contains("button", "Gerar ações").click();
    results().should("contain", "tarefas encontradas");

    cy.document().then((document) => expect(document.documentElement.outerHTML).not.to.contain("orbita-demo"));
    cy.wrap(bodies).should((all) => {
      expect(all.length).to.be.greaterThan(1);
      expect(all.join("")).not.to.contain("orbita-demo");
    });

    cy.get("select").select("bruno");
    cy.getCookie("orbita_user").should("include", { value: "bruno", httpOnly: true });
  });
});
