import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { screenNames } from "../stories/__fixtures__/storyboardMarkers";

const root = join(process.cwd(), "stories");
const storySource = readFileSync(join(root, "StoryboardScreens.stories.tsx"), "utf8");
const componentSource = readFileSync(join(root, "StoryboardScreens.tsx"), "utf8");

describe("v2 storyboard wireframes", () => {
  it("renders every canonical storyboard screen name", () => {
    for (const screenName of screenNames) {
      expect(componentSource).toContain(screenName);
    }
  });

  it("keeps story files free of copied filler text", () => {
    const combined = `${storySource}\n${componentSource}`.toLowerCase();
    expect(combined).not.toContain(`lor${"em"}`);
    expect(combined).not.toContain(`ip${"sum"}`);
  });

  it("keeps business values as bracketed markers in stories", () => {
    const renderedText = componentSource
      .replace(/import[^\n]+/g, "")
      .replace(/className=\"[^\"]+\"/g, "");
    expect(renderedText).not.toMatch(/\$[0-9]/);
    expect(renderedText).not.toMatch(/\b[0-9]+(?:\.[0-9]+)?%/);
  });
});
