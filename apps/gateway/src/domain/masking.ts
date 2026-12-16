export type Redactions = { cpf: number; email: number; secret: number };

// Sem o lookbehind, a busca recomeça no meio de cada sequência e uma entrada longa trava o processo.
const PRIVATE_KEY = /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,30}PRIVATE KEY-----|$)/g;
const KNOWN_TOKEN =
  /(?<![\w-])(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{22,}|sk-[\w-]{20,}|eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+)/g;
const QUOTED_ASSIGNMENT =
  /((?:password|passwd|passphrase|pwd|credential|secret|token|api[_-]?key)[\w-]{0,40}["']?[ \t]*[:=][ \t]*)(["'`])((?:(?!\2)[^\n])+)\2/gi;
const ENV_ASSIGNMENT =
  /^([+ -]?[ \t]*(?:export[ \t]+)?[A-Z0-9_]{0,40}(?:PASSWORD|PASSPHRASE|PWD|CREDENTIAL|SECRET|TOKEN|API_?KEY)[A-Z0-9_]{0,40}=)(?!["'`[])(\S+)/gm;
// Valores da opção `credentials` do fetch, comuns no código e que não são segredo.
const FETCH_CREDENTIALS = /^(?:include|omit|same-origin)$/;
const EMAIL = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(?![\p{L}\p{N}-])/gu;
const CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;

export function maskSensitiveData(input: string): { text: string; redactions: Redactions } {
  const redactions: Redactions = { cpf: 0, email: 0, secret: 0 };
  const mask = (kind: keyof Redactions) => {
    redactions[kind] += 1;
    return `[${kind.toUpperCase()}]`;
  };

  const text = input
    // Mantém as linhas e os marcadores do diff, para a revisão apontar a linha certa.
    .replace(PRIVATE_KEY, (block) => {
      const rest = block.split("\n").slice(1).map((line) => /^[+ -]/.exec(line)?.[0] ?? "");
      return [mask("secret"), ...rest].join("\n");
    })
    .replace(KNOWN_TOKEN, () => mask("secret"))
    .replace(QUOTED_ASSIGNMENT, (match, prefix: string, quote: string, value: string) =>
      value.includes("[SECRET]") || FETCH_CREDENTIALS.test(value) ? match : `${prefix}${quote}${mask("secret")}${quote}`,
    )
    .replace(ENV_ASSIGNMENT, (_match, prefix: string) => `${prefix}${mask("secret")}`)
    .replace(EMAIL, () => mask("email"))
    .replace(CPF, () => mask("cpf"));

  return { text, redactions };
}
