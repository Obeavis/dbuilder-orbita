import { describe, expect, it } from "vitest";

import { routeModel } from "@/domain/routing";

describe("routeModel", () => {
  it("uses the small model by default, up to 1,000 input tokens", () => {
    expect(routeModel("chat", 1000)).toEqual({ model: "orbita-small", reason: "default" });
    expect(routeModel("meeting_actions", 1)).toEqual({ model: "orbita-small", reason: "default" });
  });

  it("escalates long inputs", () => {
    expect(routeModel("chat", 1001)).toEqual({ model: "orbita-large", reason: "long_input" });
  });

  it("always escalates code review, whatever the size", () => {
    expect(routeModel("code_review", 1)).toEqual({ model: "orbita-large", reason: "code_review" });
    expect(routeModel("code_review", 5000).reason).toBe("code_review");
  });
});
