# Antislop Linter Spec

The v2 antislop gate has three layers: static TypeScript/TSX class checks, CSS token checks, and a
Playwright DOM walker for runtime behavior.

## Static Failures
1. Purple or indigo accent colors: `#6366f1`, `#8b5cf6`, `#a855f7`.
2. Gradient utility strings such as `bg-gradient-to-r from-purple-* to-blue-*`.
3. Inter as the primary font family without Inter Tight.
4. Colored-left-border cards such as `border-l-4 border-l-*`.
5. Default shadcn card shadows, including `shadow-sm` on card-like containers.
6. `h-screen` in app routes.
7. `rounded-2xl` or larger on dense Ops surfaces.
8. Generic headline matching `built for the modern (team|workflow|practice)`.
9. Production UI emoji.
10. Empty-state asset names such as `empty.svg` or `no-data.svg`.

## Static Warnings
1. Three same-height children inside `grid-cols-3`, unless tagged `data-grid="intentional"`.
2. Hero CTA text "Get Started Free" without a second specific verb.

## CSS Token Checks
- Tokens must come from `packages/tokens`.
- Huddle View uses `--denta-bg-0`, `--denta-bg-1`, `--denta-bg-2`, `--denta-accent`.
- Ops Cockpit uses border hierarchy from `--denta-line-1`, not shadows.
- Motion uses 200ms and `cubic-bezier(0.22, 1, 0.36, 1)`.
- Radius above 8px is blocked unless the route explicitly declares marketing surface scope.

## Runtime DOM Checks
For every route in the Playwright charter:
1. Every button, link, input, select, and textarea has visible `:focus-visible` style.
2. Each `lucide-react` icon has sibling text or `aria-label` plus `data-icon-purpose`.
3. Numeric tables have computed `font-variant-numeric: tabular-nums`.
4. No horizontal scroll at 390px, 768px, 1024px, or 1440px.
5. No element text is clipped by its container.
6. Huddle View target size is at least 56px for primary actions.
7. Ops Cockpit rows remain 28-32px high unless expanded.

## Honest-Preview Checks
Inventory, Inbound Voice, and Payroll screens must contain:
- "I don't have"
- "here's what I CAN do"
- either "in our pipeline", "wired up", or "not wired up yet"

They must not contain:
- "We're working on it"
- "This feature is currently unavailable"
- "Premium"
- construction or tool emoji
