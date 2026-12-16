import type { ModelId } from "@/domain/pricing";

export type Task = "chat" | "meeting_actions" | "code_review" | "code_fix";
export type RoutingReason = "default" | "long_input" | "code_review";

export const LONG_INPUT_TOKENS = 1000;

export function routeModel(task: Task, inputTokens: number): { model: ModelId; reason: RoutingReason } {
  if (task === "code_review") return { model: "orbita-large", reason: "code_review" };
  if (inputTokens > LONG_INPUT_TOKENS) return { model: "orbita-large", reason: "long_input" };
  return { model: "orbita-small", reason: "default" };
}
