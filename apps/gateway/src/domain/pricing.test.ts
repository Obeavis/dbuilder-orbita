import { describe, expect, it } from "vitest";

import { costInMicros, estimateTokens, toCurrencyUnits } from "@/domain/pricing";

describe("estimateTokens", () => {
  it("counts one token for every four characters, rounding up", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcde")).toBe(2);
  });
});

describe("costInMicros", () => {
  it("matches the reference request of the specification", () => {
    expect(costInMicros("orbita-small", 100, 80)).toBe(26_000);
    expect(costInMicros("orbita-small", 100, 500)).toBe(110_000);
    expect(toCurrencyUnits(26_000)).toBe(0.026);
  });

  it("charges more on the large model and never returns fractions", () => {
    expect(costInMicros("orbita-large", 100, 80)).toBe(340_000);
    expect(Number.isInteger(costInMicros("orbita-small", 1, 0))).toBe(true);
  });
});
