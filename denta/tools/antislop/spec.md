# Denta Anti-Slop Linter Spec

The linter is a quality gate for the UX rebuild. It is not a style preference layer; it blocks
specific fingerprints that made the first build feel like a generic generated UI.

## Static Forbidden Patterns

These fail immediately in product code:

1. Tailwind gradients: `from-purple-*`, `to-pink-*`, `bg-gradient-to-*`.
2. Text gradients or CSS `background-clip: text` used for gradient text.
3. Three sibling card grids using `grid-cols-3` without `data-grid="intentional"`.
4. Default card shadows: `shadow-sm`, `shadow-md`, `shadow-2xl`.
5. `lucide-react` decorative icon usage without a text label or accessible purpose.
6. `h-screen`; use `min-h-[100dvh]` or an equivalent tokenized min-height.
7. Missing focus-visible styling on interactive primitives.
8. Generic copy: `built for the modern`, `supercharge`, `unleash`, `revolutionize`,
   `seamlessly`.
9. Production UI emoji from the banned list in the mission.
10. `rounded-2xl` or `rounded-3xl` on dense product surfaces.
11. Stock illustration URLs or filenames from Undraw, Storyset, or Unsplash.
12. Numeric UI without tabular number styling.
13. Primary `Inter` font without `Inter Tight`.
14. Purple or indigo accents: `#6366f1`, `#8b5cf6`, `#a855f7`, CSS purple, CSS violet.
15. Generic empty state copy: `No data available`.

## Required Product Patterns

These are enforced for rebuilt product pages as soon as they opt into the v2 product shell with a
`data-denta-product-page` marker:

1. Loading skeleton, not a default spinner.
2. Error boundary or local error state with a retry button.
3. Sortable data tables with visible sort indicators.
4. Chart tooltips showing exact value and source.
5. A structural copilot panel with `data-copilot`.

## Runtime DOM Checks

When `ANTISLOP_URL` is set, `pnpm antislop` launches Playwright and checks the rendered page:

- `button`, `a`, `input`, `select`, and `textarea` have visible focus-visible styles.
- Every `svg[data-lucide]` has adjacent text or `aria-label` plus `data-icon-purpose`.
- Elements containing currency or percent values use `font-variant-numeric: tabular-nums`.
- No horizontal scroll at 390px and 1440px.
- Product pages include `[data-copilot]`.

## Honest-Preview Checks

Inventory, Inbound Voice, and Payroll surfaces must use honest-preview language:

- Required: `I don't have`.
- Required: `here's what I CAN do`.
- Required: at least one of `in our pipeline`, `wired up`, or `not wired up yet`.
- Forbidden: `We're working on it`, `This feature is currently unavailable`, `Premium`.

## Tooling Map

- `tools/antislop/index.ts`: static scanner and CLI entrypoint.
- `tools/antislop/eslint-plugin.ts`: ESLint-compatible rules for editor and CI integration.
- `tools/antislop/dom-checker.ts`: Playwright runtime DOM checker.
- `scripts/antislop.ts`: root package script wrapper.
