import type { ModelId } from "@/domain/pricing";
import type { Task } from "@/domain/routing";

export type ModelRequest = { model: ModelId; task: Task; input: string; maxOutputTokens: number };
export type ModelResult = { text: string; inputTokens: number; outputTokens: number };

export interface ModelProvider {
  generate(request: ModelRequest): Promise<ModelResult>;
}
