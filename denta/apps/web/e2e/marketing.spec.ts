import { expect, test } from "@playwright/test";

const routes = [
  "/",
  "/products/analytics",
  "/products/agent",
  "/products/voice",
  "/pricing",
  "/about",
  "/team",
  "/careers",
  "/blog",
  "/blog/collection-rate-is-an-operating-system",
  "/legal/privacy",
  "/legal/terms",
  "/legal/security",
  "/style"
] as const;

const blockedCopy = [
  "lo" + "rem",
  "ip" + "sum",
  "super" + "charge",
  "un" + "leash",
  "revolution" + "ize",
  "next" + "-gen",
  "seam" + "lessly",
  "effort" + "lessly"
] as const;

const blockedClasses = [
  "from-" + "purple-",
  "to-" + "pink-",
  "bg-" + "gradient-to-",
  "shadow-" + "2xl",
  "text-" + "gradient",
  "from-" + "violet-"
] as const;

test.describe("marketing pages", () => {
  for (const route of routes) {
    test(`${route} renders with clean links and copy`, async ({ page, baseURL }) => {
      test.setTimeout(60_000);
      await page.goto(route);
      await expect(page.locator("body")).toBeVisible();

      const bodyText = (await page.locator("body").innerText()).toLowerCase();
      for (const term of blockedCopy) {
        expect(bodyText).not.toContain(term);
      }
      expect(bodyText).not.toMatch(/[\u{1f300}-\u{1faff}]/u);

      const classNames = await page.locator("[class]").evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("class") ?? "").join(" ")
      );
      for (const pattern of blockedClasses) {
        expect(classNames).not.toContain(pattern);
      }

      const hrefs = await page.locator("a").evaluateAll((links) =>
        links.map((link) => link.getAttribute("href") ?? "")
      );
      for (const href of hrefs) {
        expect(href).not.toBe("");
        expect(href).not.toBe("#");
        if (href.startsWith("mailto:")) {
          continue;
        }
        const url = new URL(href, baseURL);
        if (url.origin === baseURL) {
          const response = await page.request.get(url.pathname);
          expect(response.status()).toBeLessThan(400);
        }
      }
    });
  }
});
