import type { z } from "zod";

import { AppError } from "@/domain/errors";

export function parseInput<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;

  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    fields[issue.path.join(".") || "body"] ??= issue.message;
  }
  throw new AppError(422, "VALIDATION_FAILED", "Confira os campos enviados.", { fields });
}
