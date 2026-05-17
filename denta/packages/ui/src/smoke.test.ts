import { describe, expect, it } from "vitest";

import { Button } from "./index";

describe("ui package", () => {
  it("exports the button primitive", () => {
    expect(Button).toBeTypeOf("function");
  });
});
