export type DomCheckResult = {
  failures: string[];
};

const interactiveSelector = "button, a[href], input, select, textarea, [role='button']";

export async function runDomChecks(url: string): Promise<DomCheckResult> {
  const failures: string[] = [];
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });

  try {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 }
    ]) {
      const page = await browser.newPage({ viewport });
      await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (overflow) {
        failures.push(`${url} has horizontal overflow at ${viewport.width}px`);
      }

      const missingCopilot = await page.evaluate(() => {
        const productPage = document.querySelector("[data-denta-product-page]");
        return Boolean(productPage && !document.querySelector("[data-copilot]"));
      });
      if (missingCopilot) {
        failures.push(`${url} is a product page without [data-copilot]`);
      }

      const numericFailures = await page.locator("text=/[$%]/").evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const style = window.getComputedStyle(node);
            return !style.fontVariantNumeric.includes("tabular-nums");
          })
          .slice(0, 8)
          .map((node) => node.textContent?.trim() ?? "numeric element")
      );
      for (const value of numericFailures) {
        failures.push(`${url} numeric element lacks tabular nums: ${value}`);
      }

      const focusFailures = await page.locator(interactiveSelector).evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const element = node as HTMLElement;
            const style = window.getComputedStyle(element, ":focus-visible");
            return style.outlineStyle === "none" && style.boxShadow === "none";
          })
          .slice(0, 8)
          .map((node) => (node as HTMLElement).outerHTML.slice(0, 140))
      );
      for (const value of focusFailures) {
        failures.push(`${url} interactive element has no visible focus style: ${value}`);
      }

      const lucideFailures = await page.locator("svg[data-lucide]").evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const svg = node as SVGElement;
            const parent = svg.parentElement;
            const hasLabel = Boolean(svg.getAttribute("aria-label") && svg.getAttribute("data-icon-purpose"));
            const siblingText = parent?.textContent?.replace(/\s+/g, " ").trim();
            return !hasLabel && !siblingText;
          })
          .slice(0, 8)
          .map((node) => (node as SVGElement).outerHTML.slice(0, 140))
      );
      for (const value of lucideFailures) {
        failures.push(`${url} lucide icon lacks accessible purpose: ${value}`);
      }

      await page.close();
    }
  } finally {
    await browser.close();
  }

  return { failures };
}
