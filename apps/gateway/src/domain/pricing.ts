export type ModelId = "orbita-small" | "orbita-large";
export type Currency = "BRL" | "USD";

// Valores em milionésimos da moeda, para não somar ponto flutuante.
export const CURRENCY: Currency = "BRL";
export const PRICES_PER_1K_TOKENS: Record<ModelId, { input: number; output: number }> = {
  "orbita-small": { input: 100_000, output: 200_000 },
  "orbita-large": { input: 1_000_000, output: 3_000_000 },
};

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function costInMicros(model: ModelId, inputTokens: number, outputTokens: number): number {
  const price = PRICES_PER_1K_TOKENS[model];
  return Math.ceil((inputTokens * price.input + outputTokens * price.output) / 1000);
}

export function toCurrencyUnits(micros: number): number {
  return micros / 1_000_000;
}
