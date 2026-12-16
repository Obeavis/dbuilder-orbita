import { expect, it } from "vitest";

import config from "./next.config";

it("does not log the arguments of server actions, which carry the notes", () => {
  expect(config.logging).toMatchObject({ serverFunctions: false });
});
