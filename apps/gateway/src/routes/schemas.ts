import { z } from "zod";

const OUTPUT_TOKENS = "Informe um número inteiro de 1 a 2000.";
const AUDIT_LIMIT = "Informe um número inteiro de 1 a 200.";

export const completionBody = z.object(
  {
    task: z.enum(["chat", "meeting_actions", "code_review", "code_fix"], {
      error: "Use chat, meeting_actions, code_review ou code_fix.",
    }),
    input: z
      .string({ error: "Envie o texto do pedido." })
      .min(1, "Envie o texto do pedido.")
      .max(50_000, "O texto passa de 50.000 caracteres."),
    maxOutputTokens: z.int({ error: OUTPUT_TOKENS }).min(1, OUTPUT_TOKENS).max(2000, OUTPUT_TOKENS).default(500),
  },
  { error: "Envie um objeto JSON." },
);

export const completionHeaders = z.object({
  "idempotency-key": z
    .string()
    .regex(/^[\w.:-]{1,128}$/, "Use até 128 letras, números, ponto, dois-pontos, hífen ou sublinhado.")
    .optional(),
});

export const auditQuery = z.object({
  limit: z.coerce.number({ error: AUDIT_LIMIT }).int(AUDIT_LIMIT).min(1, AUDIT_LIMIT).max(200, AUDIT_LIMIT).default(50),
});
