import { describe, expect, it } from "vitest";

import { maskSensitiveData } from "@/domain/masking";

// Montados em partes para o repositório não conter nada com cara de segredo real.
const awsKey = "AKIA" + "ABCDEFGHIJKLMNOP";
const githubToken = "ghp_" + "a".repeat(36);
const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxIn0", "c2lnbmF0dXJl"].join(".");

describe("maskSensitiveData", () => {
  it.each(["123.456.789-09", "12345678909", "123456789-09"])("masks the CPF %s", (cpf) => {
    const result = maskSensitiveData(`CPF: ${cpf}.`);

    expect(result.text).toBe("CPF: [CPF].");
    expect(result.redactions.cpf).toBe(1);
  });

  it("leaves longer numbers and CNPJ alone", () => {
    const input = "pedido 123456789012 do CNPJ 12.345.678/0001-95";

    expect(maskSensitiveData(input).text).toBe(input);
  });

  it("masks e-mails, including accented and tagged addresses", () => {
    const result = maskSensitiveData("Fale com joão.silva+rh@empresa.com.br ou ana@x.io.");

    expect(result.text).toBe("Fale com [EMAIL] ou [EMAIL].");
    expect(result.redactions.email).toBe(2);
  });

  it("does not treat package versions as e-mails", () => {
    const input = 'pnpm@12.29.0 "typescript@6.0.3" fastify@5.12.9';

    expect(maskSensitiveData(input).text).toBe(input);
  });

  it.each([awsKey, githubToken, jwt, "sk-" + "x".repeat(24)])("masks the token %s", (token) => {
    expect(maskSensitiveData(`key ${token} end`).text).toBe("key [SECRET] end");
  });

  it.each([
    ['const password = "hunter2";', 'const password = "[SECRET]";'],
    ['{ "apiKey": "abc123" }', '{ "apiKey": "[SECRET]" }'],
    ["secretKey: 'abc'", "secretKey: '[SECRET]'"],
    ['const pwd = "abc";', 'const pwd = "[SECRET]";'],
    ['dbPwd: "abc"', 'dbPwd: "[SECRET]"'],
    ["passphrase = 'abc'", "passphrase = '[SECRET]'"],
    ["+DB_PWD=hunter2", "+DB_PWD=[SECRET]"],
    ['credential = "abc"', 'credential = "[SECRET]"'],
    ['dbCredentials: "user:abc"', 'dbCredentials: "[SECRET]"'],
    ["AWS_CREDENTIALS=abc123", "AWS_CREDENTIALS=[SECRET]"],
    ["+DB_PASSWORD=hunter2", "+DB_PASSWORD=[SECRET]"],
    ['AWS_SECRET_ACCESS_KEY="abc"', 'AWS_SECRET_ACCESS_KEY="[SECRET]"'],
    ['"aws_secret_access_key": "abc"', '"aws_secret_access_key": "[SECRET]"'],
  ])("masks the assigned value in %s", (input, expected) => {
    expect(maskSensitiveData(input)).toEqual({
      text: expected,
      redactions: { cpf: 0, email: 0, secret: 1 },
    });
  });

  it("counts a secret only once when two patterns match it", () => {
    const result = maskSensitiveData(`token = "Bearer ${githubToken}"`);

    expect(result.text).toBe('token = "Bearer [SECRET]"');
    expect(result.redactions.secret).toBe(1);
  });

  it.each(["include", "omit", "same-origin"])("keeps the fetch option credentials: %s", (mode) => {
    const input = `fetch(url, { credentials: "${mode}" })`;

    expect(maskSensitiveData(input).text).toBe(input);
  });

  it("does not mask code that only mentions a token", () => {
    const input = "const token = getToken(); let maxOutputTokens: number = 500;";

    expect(maskSensitiveData(input).text).toBe(input);
  });

  it("masks a private key and keeps the diff lines", () => {
    const input = [
      "+-----BEGIN RSA PRIVATE KEY-----",
      "+MIIEowIBAAKCAQEA",
      "+-----END RSA PRIVATE KEY-----",
      "+next",
    ].join("\n");

    expect(maskSensitiveData(input).text).toBe("+[SECRET]\n+\n+\n+next");
  });

  it.each(["a", "eyJ", "TOKEN", "secret_", "\n", "1", "a.", "a@1.", "-----BEGIN "])(
    "stays fast on 50,000 characters of %j",
    (chunk) => {
      const input = chunk.repeat(Math.ceil(50_000 / chunk.length));
      const start = performance.now();

      maskSensitiveData(input);

      expect(performance.now() - start).toBeLessThan(500);
    },
  );
});
