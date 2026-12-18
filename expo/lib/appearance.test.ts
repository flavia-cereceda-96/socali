import { expect, test } from "bun:test";

import { appearanceFor } from "./appearance-choice";

test("the app opens light when nothing has been chosen", () => {
  expect(appearanceFor(null)).toBe("light");
});

test("the app opens dark only when dark mode was turned on", () => {
  expect(appearanceFor("dark")).toBe("dark");
  expect(appearanceFor("light")).toBe("light");
});
