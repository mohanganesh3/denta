# MISSION.md — Denta UX Rebuild

> **Paste this entire file as a single `/goal` into Codex CLI.**
> Model: `gpt-5.5` | Reasoning: `xhigh` | Sandbox: `workspace-write` | Flags: `--ask-for-approval on-failure --search`
> Playwright MCP must be attached: `codex mcp add playwright -- npx -y @playwright/mcp@latest --headless --isolated`
> Resume from: `/Users/mohanganesh/trydenta/denta` at commit `55124fb`

---

/goal

## 0. WHY YOU ARE REBUILDING

The v1 build at commit 55124fb is technically complete but **a real dentist would rate it 0/10**. The dashboard is sparse. The chatbot is in the wrong place. The UI looks AI-generated. Charts are missing or broken. The marketing site has no soul. Nothing feels like a product a doctor would trust with their practice data. The operator (Kumar) saw it and said: "I find everything weird. I rate it 2/10. It was done by a dumb person."

**You are now rebuilding the entire frontend, UX, and integration layer from scratch.** Keep backend code that works (auth, RBAC, seed, KPI queries, agent runtime). Throw away every single frontend file. Redesign from wireframes. Build like a senior product designer + senior frontend engineer pair who have shipped clinical software before.

The standard is not "tests pass." The standard is: **a dentist opens this on their office computer and says "this is mine."**

---

## 1. DESIGN PRINCIPLES (read before touching any code)

These are non-negotiable. Violating any one fails the goal.

**P1. Three-Second Rule.** A clinician glances at ANY screen and knows what matters in 3 seconds. The most important number is the biggest. The most urgent item has color. Everything else recedes.

**P2. Progressive Disclosure.** Show the minimum needed. Details expand on click/hover. No screen dumps every field at once. A dashboard is NOT a spreadsheet.

**P3. Role-Specific Surfaces.** Dentists see clinical + production. Office managers see operations + billing. Front desk sees schedule + patient flow. The nav, the defaults, the density ALL change per role. One-size-fits-all is the v1 mistake.

**P4. The Copilot Is Right-Side, Always Present.** The AI agent lives in a persistent right-side panel (360px, collapsible to icon strip). It is NOT a separate page. It is NOT a centered chatbot modal. It is the copilot pattern — like Cursor's AI sidebar, like GitHub Copilot Chat. It sees the current page context. It can act on it. ⌘K opens it. Every action the user can do manually, the copilot can do via tool call.

**P5. No Decorative Elements.** Every pixel earns its place. No stock illustrations. No emoji. No gradient heroes. No three-card feature grids. If it doesn't help the dentist make a decision or take an action, delete it.

**P6. Density Is Trust.** Sparse UIs feel like demos. Dense, well-organized UIs feel like tools professionals use. Target Linear/Attio density (28-32px rows, tabular-nums, compact labels, tight spacing) — not Notion/consumer density.

**P7. Real Data Only.** Every number on every screen traces to either Open Dental API, QuickBooks sandbox, Gusto demo, or the seeded Postgres DB. If a number has no real source, the screen shows an honest empty state, never a fake value.

---

## 2. WIREFRAMES — Every Screen, Specified

Before writing ANY React code, create ASCII wireframes in `docs/wireframes/` for every screen below. Commit them. Then build to the wireframes. If the built screen doesn't match the wireframe, the screen is wrong, not the wireframe.

### 2A. App Shell (shared across all product pages)

```
┌─────────────────────────────────────────────────────────────────────┐
│ ◉ Denta          [Location ▾]    [⌘K]    [🔔]    [Avatar ▾]       │
├──────────┬──────────────────────────────────────────┬───────────────┤
│ Nav 200px│           Main Content                   │ Copilot 360px │
│          │                                          │               │
│ Dashboard│  (varies per page — see below)           │ [💬 Agent]    │
│ Schedule │                                          │               │
│ Patients │                                          │ Streaming     │
│ Claims   │                                          │ tool cards    │
│ Recall   │                                          │ HITL cards    │
│ Reports  │                                          │ citations     │
│ Inventory│                                          │               │
│ Payroll  │                                          │ [Voice 🎙]    │
│ Voice    │                                          │               │
│ Settings │                                          │ [Input ____]  │
│          │                                          │ [Send]        │
├──────────┴──────────────────────────────────────────┴───────────────┤
│ Status bar: "Connected to Open Dental ✓  QuickBooks ✓  Agent idle" │
└─────────────────────────────────────────────────────────────────────┘
```

Key rules:
- Left nav: 200px, icon+label, collapsible to 56px icon-only. Active item has accent bg, not bold text.
- Main content: fluid. Never wider than 1200px centered. Always has breadcrumb.
- Right copilot: 360px fixed. Collapsible to 48px icon strip. Toggle via ⌘K or click. The copilot shares the agent thread — conversations persist across page changes. When copilot is collapsed, the main content takes the full width.
- Status bar at bottom: connection health for Open Dental, QuickBooks, Sarvam. Agent status (idle/thinking/waiting-for-approval).
- NO floating chat bubbles. NO bottom-right circles. The copilot is structural, not a widget.

### 2B. Dashboard

The dashboard is the MOST IMPORTANT screen. v1's was "sparse and worst." Fix:

```
┌─ Dashboard ─────────────────────────────────────────────────────┐
│                                                                 │
│  Today: Tuesday, May 19, 2026                                   │
│                                                                 │
│  ┌─ Production ──────┐ ┌─ Collections ───────┐ ┌─ Patients ──┐ │
│  │ $7,800 / $9,200   │ │ 96.2%  ↑ 1.4pp     │ │ 24 today    │ │
│  │ [████████░░] 85%  │ │ Target: 98%         │ │ 3 new       │ │
│  │ Gap: -$1,400      │ │ MTD: $142,800       │ │ 2 no-show   │ │
│  └───────────────────┘ └─────────────────────┘ └─────────────┘ │
│                                                                 │
│  ┌─ Production Trend (30d) ────────────────────────────────────┐│
│  │  [Area chart: daily production vs target, accent fill]      ││
│  │  Hover: shows day + value + delta                           ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
│  ┌─ Provider Scorecards ─────┐ ┌─ Schedule Gaps Today ────────┐│
│  │ Dr. Patel   $2,450  ████  │ │ 10:30 AM  Op 2  60min  hyg  ││
│  │ Dr. Kim     $1,890  ███   │ │  2:15 PM  Op 1  45min  rest ││
│  │ Hyg. Torres $1,200  ██   │ │ [Fill gaps →]               ││
│  │ Hyg. Adams  $  940  █    │ │                              ││
│  │ [View all →]              │ │                              ││
│  └───────────────────────────┘ └──────────────────────────────┘│
│                                                                 │
│  ┌─ AR Aging ────────────────┐ ┌─ Open Claims ───────────────┐│
│  │ 0-30   $42,100  [████]    │ │ 12 claims > 30d  $18,200    ││
│  │ 31-60  $18,200  [██]      │ │  4 claims > 60d  $ 6,800    ││
│  │ 61-90  $ 9,400  [█]       │ │  2 claims > 90d  $ 3,100    ││
│  │ 90+    $ 4,200  [░]       │ │ [Review claims →]           ││
│  └───────────────────────────┘ └──────────────────────────────┘│
│                                                                 │
│  ┌─ This Week ───────────────────────────────────────────────┐ │
│  │ Mon $8,200 ✓ | Tue $7,800 ◉ | Wed $— | Thu $— | Fri $—  │ │
│  │ Week target: $46,000  |  Pace: on track                   │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

Dashboard rules:
- TOP ROW: 3 KPI cards. Each: metric name (small), value (large, Geist Mono, tabular-nums), target, delta with directional arrow, mini progress bar or sparkline. Green/amber/red border-left (2px) based on target proximity. Not purple. Not gradient.
- CHARTS: Recharts with custom theme. Area chart for production trend (accent fill at 8% opacity, not solid). No default Recharts colors — use the design tokens. Tooltips show exact values + source table.
- PROVIDER SCORECARDS: horizontal bar chart or inline bars. Sorted by production. Clickable → opens `/providers/[id]`.
- SCHEDULE GAPS: today's unfilled slots. Each row: time, operatory, duration, type (hyg/restorative). "Fill gaps" CTA → triggers the Scheduling Agent in the copilot.
- AR AGING: stacked horizontal bar. Each bucket clickable → filters Claims page.
- OPEN CLAIMS: counts by age bucket. Clickable → Claims page filtered.
- WEEK VIEW: mini calendar strip. Past days show actual production (green check if ≥ target). Today is active. Future days show scheduled.

### 2C. Schedule Page

```
┌─ Schedule ──────────────────────────────────────────────────────┐
│ [← Prev]  Tuesday, May 19, 2026  [Next →]  [Day|Week] [+ New] │
│                                                                 │
│  Time   │ Op 1 (Dr. Patel)  │ Op 2 (Hyg. Torres)│ Op 3 (rest) │
│  8:00   │ ██ Johnson, M     │ ██ Garcia, L       │             │
│  8:30   │ ██ D2740 Crown    │ ██ D1110 Prophy    │             │
│  9:00   │ ██                │ ██                  │ ██ Lee, K   │
│  9:30   │ ░░ (available)    │ ██ Rivera, S        │ ██ D0120    │
│  10:00  │ ██ Chen, W        │ ██ D1110 Prophy     │ ██          │
│  10:30  │ ░░ GAP 60min      │ ░░ GAP 30min        │ ██ Park, J  │
│  ...    │                   │                     │             │
│                                                                 │
│  Legend: ██ Booked  ░░ Available  🔴 No-show  🟡 Unconfirmed    │
└─────────────────────────────────────────────────────────────────┘
```

- Operatory columns. Color-coded by status. Click a slot → appointment detail sheet slides up from bottom (Vaul drawer pattern). Click a gap → copilot suggests recall patients to fill it.
- Provider filter row at top. Multi-select.
- Time column: 30-min increments. Scroll if needed. Current time has a red horizontal rule across all columns.

### 2D. Claims Page

```
┌─ Claims ────────────────────────────────────────────────────────┐
│ [All | Draft | Submitted | Paid | Denied | Appealed] [Search]  │
│ [Carrier ▾] [Provider ▾] [Age ▾] [Date range]                  │
│                                                                 │
│  Claim #  │ Patient     │ Provider  │ Amount  │ Status │ Age    │
│  4471     │ Johnson, M  │ Dr. Patel │ $1,240  │ ⬤ Paid │ 18d   │
│  4472     │ Garcia, L   │ Hyg.Torres│ $  380  │ ⬤ Sub  │ 12d   │
│  4473     │ Lee, K      │ Dr. Kim   │ $2,100  │ 🔴 Den │ 64d   │
│  4474     │ Rivera, S   │ Hyg.Adams │ $  280  │ ⬤ Draft│  2d   │
│  ...      │             │           │         │        │        │
│                                                                 │
│  [Post selected claims]  [Appeal denied]  [Export]              │
└─────────────────────────────────────────────────────────────────┘
```

- Data table with sortable columns, fixed header, row hover highlight, batch selection checkboxes.
- Status pills: Draft (gray), Submitted (blue), Paid (green), Denied (red), Appealed (amber). NOT emoji — small colored dots + text.
- "Post selected claims" → triggers Claims Agent in copilot → HITL approval card appears in copilot panel.
- Click a row → detail sheet with claim line items, CDT codes, insurance info, EOB if available, timeline of status changes.

### 2E. Copilot Panel (RIGHT SIDE — the most important UX element)

```
┌─ Copilot ──────────────────────────┐
│ Denta AI                    [─] [×]│
│────────────────────────────────────│
│                                    │
│ ┌─ Agent message ───────────────┐  │
│ │ Your collection rate for L3   │  │
│ │ dropped to 92% this month.    │  │
│ │ I found 8 unpaid claims from  │  │
│ │ Delta Dental, all 60+ days.   │  │
│ │                               │  │
│ │ ┌─ Citation ────────────────┐ │  │
│ │ │ claims #4473, #4481...    │ │  │
│ │ │ Source: claims table      │ │  │
│ │ └───────────────────────────┘ │  │
│ └───────────────────────────────┘  │
│                                    │
│ ┌─ Tool Call Card ──────────────┐  │
│ │ 🔧 sql_query                  │  │
│ │ metric: open_claims_aging     │  │
│ │ filter: carrier="Delta Dental"│  │
│ │ Status: ✓ Complete (0.8s)     │  │
│ │ [Expand result →]             │  │
│ └───────────────────────────────┘  │
│                                    │
│ ┌─ HITL Approval Card ─────────┐  │
│ │ ⚠ Post 3 claims to Delta     │  │
│ │                               │  │
│ │ Claim #4473  $2,100  Lee, K   │  │
│ │ Claim #4481  $1,680  Park, J  │  │
│ │ Claim #4489  $  940  Chen, W  │  │
│ │                               │  │
│ │ Total: $4,720                 │  │
│ │                               │  │
│ │ [✓ Approve]  [✏ Edit]  [✗ Deny]│ │
│ └───────────────────────────────┘  │
│                                    │
│ ┌─ Voice Mode ─────────────────┐  │
│ │ [🎙 Tap to speak]            │  │
│ │ Or type below                 │  │
│ └───────────────────────────────┘  │
│                                    │
│ ┌──────────────────────────────┐  │
│ │ Ask about your practice...   │  │
│ └──────────────────────────────┘  │
│ [Send]                             │
└────────────────────────────────────┘
```

Copilot rules:
- **Page-aware context**: when user is on `/claims`, the copilot auto-shows a prompt like "I can see 4 denied claims. Want me to draft appeals?" When on `/schedule`, it shows gaps. When on `/dashboard`, it offers to explain any KPI.
- **Streaming**: tokens appear one by one. Tool call cards appear inline as the agent works. They show tool name, arguments, status (running/complete/failed), duration. Clicking expands to show raw result.
- **HITL cards**: for any write action. Shows before/after diff. Three buttons: Approve (green), Edit (opens inline editor), Deny (red). After action: card collapses to one line "✓ 3 claims posted · audit #a4f2c1".
- **Voice toggle**: bottom of copilot. Tap mic → VAD activates → speaks to Sarvam STT → response via Sarvam TTS → plays in browser. Transcript appears as chat messages.
- **Slash commands**: `/schedule fill-gaps`, `/claims post-denied`, `/report daysheet`, `/report month-close`, `/recall score`. These route to the correct subagent.
- **Citations**: every numerical answer has a small citation chip. Clicking it highlights the source row in the main content area (if on the relevant page) or opens a mini data viewer.

### 2F. Marketing Home (`/`)

NOT a generic SaaS landing page. This is what Jack Beecher would ship:

```
┌─────────────────────────────────────────────────────────────────┐
│ Denta     [Product ▾]  [Pricing]  [Blog]  [About]    [Log in]  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Know your practice.                                            │
│  Grow your practice.                                            │
│                                                                 │
│  The only platform that connects your clinical,                 │
│  accounting, and payroll data — then puts an AI                 │
│  agent on top that actually does the work.                      │
│                                                                 │
│  [Get started]  [See the dashboard →]                           │
│                                                                 │
│  ┌─ REAL PRODUCT SCREENSHOT ──────────────────────────────────┐ │
│  │ (actual screenshot of the dashboard with real data)        │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                 │
│  Connected to:  [Open Dental logo]  [QuickBooks logo]  [Gusto] │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  "Show me last month's P&L"                                     │
│                                                                 │
│  ┌─ AI Chat Demo Strip ──────────────────────────────────────┐  │
│  │ (animated demo of agent answering a real query with       │  │
│  │  tool calls, citations, and a chart — NOT a fake mockup)  │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  What Denta automates                                           │
│                                                                 │
│  ┌─ Insurance Claims ──┐  ┌─ Scheduling ──────┐                │
│  │ Auto-post claims    │  │ Fill gaps from    │                │
│  │ Track denials       │  │ recall. AI calls  │                │
│  │ Draft appeals       │  │ patients to book. │                │
│  │ [Learn more →]      │  │ [Learn more →]    │                │
│  └─────────────────────┘  └───────────────────┘                │
│                                                                 │
│  ┌─ Reports ───────────┐  ┌─ Voice Agent ─────┐                │
│  │ Daysheet, P&L,      │  │ Outbound recall   │                │
│  │ month-close. Posts   │  │ calls. Reschedule │                │
│  │ to QuickBooks.       │  │ no-shows. Inbound │                │
│  │ [Learn more →]       │  │ coming soon.      │                │
│  └──────────────────────┘  └───────────────────┘                │
│                                                                 │
│  ┌─ Inventory ─────────┐  ┌─ Payroll ─────────┐                │
│  │ Pipeline preview    │  │ Pipeline preview  │                │
│  │ Track par levels    │  │ Dental-aware runs │                │
│  │ [Join waitlist →]   │  │ [Join waitlist →] │                │
│  └─────────────────────┘  └───────────────────┘                │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  Pricing: Basic (free) | Pro ($X/mo) | Custom                   │
├─────────────────────────────────────────────────────────────────┤
│  Footer: About | Team | Blog | Careers | Legal | © 2026 Denta  │
└─────────────────────────────────────────────────────────────────┘
```

Marketing rules:
- Hero has REAL product screenshot, not an illustration. Capture via Playwright from the running dashboard.
- AI chat demo strip is an ANIMATED replay of a real agent session (recorded tool calls + streaming text), not a static mockup.
- Feature grid is 2×3, not 3×1. Each card: headline, 2-line description, CTA. Pipeline features are honest: "Pipeline preview" label + "Join waitlist" CTA instead of "Get started."
- NO purple gradients. NO stock photography. NO emoji bullets. NO "revolutionize your practice."
- Integrations strip shows REAL logos of Open Dental, QuickBooks, Gusto. Use official SVG marks, not stock icons.

### 2G. Other Pages (wireframe briefly, build fully)

- `/schedule` — calendar grid per §2C
- `/patients` — searchable data table, click → patient detail with visit history, treatment plans, insurance, recall status
- `/claims` — per §2D
- `/recall` — scored recall list, batch select, "Run outbound block" button → Voice Agent
- `/reports` — report builder: Daysheet, Month-Close, P&L, AR Aging, Provider Scorecards. Each generates PDF + optional QBO posting
- `/inventory` — HONEST PREVIEW: real screen design, honest "pipeline" agent dialog, QBO vendor spend data
- `/payroll` — HONEST PREVIEW: real screen with Gusto demo reads, honest "pipeline" agent dialog
- `/voice` — voice agent control panel: call queue, live transcript, manual takeover, call history
- `/settings` — integrations (OD/QBO/Gusto connection status), users, roles, locations, agent preferences
- `/login` — clean, single-card, no illustration, just logo + email + password + "Sign in"

---

## 3. DESIGN SYSTEM TOKENS

Write to `packages/ui/tokens.css` and wire into Tailwind v4 `@theme`:

```css
:root {
  /* Background */
  --bg-0: #FAFAF8;      /* warm near-white, not pure #FFF */
  --bg-1: #F3F3F0;      /* subtle section bg */
  --bg-2: #E8E8E4;      /* card hover */
  --bg-surface: #FFFFFF; /* cards, modals */

  /* Dark mode */
  --dark-bg-0: #0B0C0E;
  --dark-bg-1: #13141A;
  --dark-bg-2: #1C1D24;
  --dark-bg-surface: #1A1B22;

  /* Foreground */
  --fg-0: #0E0F11;      /* primary text */
  --fg-1: #4B4D52;      /* secondary */
  --fg-2: #8B8D93;      /* tertiary/placeholder */

  /* Accent — one only, clinical teal */
  --accent: #0D7C66;
  --accent-hover: #0A6B58;
  --accent-subtle: rgba(13, 124, 102, 0.08);

  /* Semantic */
  --positive: #1A7F4C;
  --warning: #B8860B;
  --danger: #C03030;

  /* Borders */
  --line-1: rgba(0, 0, 0, 0.06);
  --line-2: rgba(0, 0, 0, 0.12);

  /* Typography */
  --font-body: 'Inter Tight', system-ui;
  --font-mono: 'Geist Mono', 'SF Mono', monospace;
  --font-display: 'Fraunces', Georgia, serif;

  /* Spacing: 4px grid */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
  --space-16: 64px;

  /* Radius */
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;

  /* Motion */
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
  --duration: 200ms;

  /* Row density */
  --row-height: 32px;
  --row-height-compact: 28px;
}
```

Typography rules:
- Inter Tight (NOT Inter) for all body/UI via `next/font/local`
- Geist Mono for ALL numbers, claim IDs, amounts, dates, KPIs — `font-variant-numeric: tabular-nums`
- Fraunces for the marketing hero and founder letter ONLY — never inside the product app
- Display sizes: 32/36 H1, 24/28 H2, 18/22 H3, 14/18 body, 12/16 meta
- Letter-spacing: -0.02em on display, 0 on body, +0.04em on uppercase labels

---

## 4. ANTI-AI-SLOP LINTER (`tools/antislop/`)

Build this as a real ESLint plugin + Playwright DOM checker. `pnpm antislop` runs it. Must pass before any goal is marked done.

**Forbidden patterns (auto-fail):**
1. `from-purple-*`, `to-pink-*`, `bg-gradient-to-*` in any product page
2. `text-gradient` or any CSS `background-clip: text` gradient
3. Three sibling cards with identical structure inside `grid-cols-3` without `data-grid="intentional"`
4. Default shadcn shadows (`shadow-sm`, `shadow-md` from default config)
5. `lucide-react` icon without adjacent text label or `aria-label` + `data-icon-purpose`
6. `h-screen` (use `min-h-dvh`)
7. Missing `:focus-visible` ring on any interactive element
8. Headline matching `/built for the modern|supercharge|unleash|revolutionize|seamlessly/i`
9. Emoji in product UI copy (✨ 🚀 ⚡ 💎 🎉 💡 🔧 🚧)
10. `rounded-2xl` or `rounded-3xl` on dense data surfaces
11. Stock illustration URLs (`undraw.co`, `storyset.com`, `unsplash.com`)
12. Missing `font-variant-numeric: tabular-nums` on elements containing `$` or `%`
13. `Inter` without `Tight` variant (catch `font-family: 'Inter'` without `Tight`)
14. Any `color: purple` or `color: violet` or `#6366F1` or `#8B5CF6`
15. Generic empty state text ("No data available" — must be contextual: "No claims match these filters")

**Required patterns (auto-fail if missing):**
1. Every page has loading skeleton (shimmer, not spinner)
2. Every page has error boundary with retry button
3. Every data table has sortable columns with visible sort indicators
4. Every chart tooltip shows exact value + source
5. Copilot panel present on every product page (test: `document.querySelector('[data-copilot]')`)

---

## 5. BUILD GOALS (13 goals, wireframes first)

**Goal 1 — Wireframes + Design System + Linter.** Create all `docs/wireframes/*.md` from §2. Build `packages/ui/tokens.css`. Build `tools/antislop/`. Commit. **Acceptance**: wireframes exist for every screen; `pnpm antislop` runs (passes vacuously on empty app). **NO CODE besides wireframes, tokens, and linter.**

**Goal 2 — App Shell + Design Primitives.** Build the shell from §2A: left nav, main content, right copilot panel, status bar. Build primitives: `Button`, `Card`, `DataTable`, `KPIStat`, `Sheet` (Vaul drawer), `CommandPalette` (cmdk), `Badge`, `Chart` wrapper, `CopilotPanel`, `HITLCard`, `ToolCallCard`, `CitationChip`, `EmptyState`, `LoadingSkeleton`, `ErrorBoundary`. Each primitive in `packages/ui/` with a Storybook story. **Acceptance**: Playwright screenshots of shell at 1440px and 390px; `pnpm antislop` green; copilot panel toggles via ⌘K.

**Goal 3 — Dashboard.** Build exactly per §2B wireframe. Real KPI data from `/api/kpis/*`. Real charts (Recharts, custom themed). Provider scorecards. Schedule gaps. AR aging. Week strip. **Acceptance**: Playwright screenshot matches wireframe structure; every number traces to an API response (network intercept test); `pnpm antislop` green; 3-second-rule visual check (capture screenshot, `view_image`, self-grade: can you identify the production gap in <3 seconds?).

**Goal 4 — Schedule + Patients + Claims pages.** Build per wireframes. Operatory calendar grid. Patient data table with search. Claims table with filters, batch selection, status pills. **Acceptance**: all three pages render with real data; sorting works; filtering works; click-through to detail sheets works.

**Goal 5 — Copilot Panel (the main event).** Wire the copilot to the LangGraph agent SSE endpoint. Implement: streaming tokens, tool call cards (inline, expandable), HITL approval cards (approve/edit/deny), citation chips (clickable → highlights source), page-context awareness (copilot knows which page user is on and adapts suggestions), voice toggle (mic → Sarvam STT → agent → Sarvam TTS → audio playback), slash commands. **Acceptance**: ask "show me unpaid claims older than 60 days" → agent streams answer with tool cards and citations → citation clicks highlight the claim row on `/claims`; trigger a write action → HITL card renders → approve → audit log row written.

**Goal 6 — Recall + Scheduling Agent.** Recall page with scored patient list. "Fill gaps" flow: copilot suggests recall patients for open slots, user approves, agent books via Open Dental API (or seeded DB with HITL). **Acceptance**: end-to-end fill-gap flow works from dashboard → copilot → HITL → appointment appears in schedule.

**Goal 7 — Claims Agent + Insurance Posting.** From Claims page, select denied claims → copilot drafts appeal letters → HITL approval → posts to Open Dental. Auto-post flow: copilot identifies ready-to-post draft claims → batch HITL → posts. **Acceptance**: 3 claims posted end-to-end with audit trail.

**Goal 8 — Reports Agent + QuickBooks Integration.** Daysheet generation. Month-close packet. QBO journal entry posting with HITL. P&L report from QBO sandbox. **Acceptance**: daysheet PDF renders with real data; JE posted to QBO sandbox visible in QBO UI.

**Goal 9 — Voice Agent (outbound + browser copilot voice).** Outbound call simulation (WebRTC two-tab pattern). Copilot voice mode (mic in copilot panel). Sarvam Saaras STT + Bulbul TTS. Manual takeover. Transcript persistence. **Acceptance**: simulated outbound call books an appointment; copilot voice answers a KPI question correctly.

**Goal 10 — Marketing Site.** Build per §2F. Real product screenshots (Playwright-captured from running app). Animated agent demo strip. Integration logos. Pricing. Blog with 6 real posts. **Acceptance**: Playwright crawl — no broken links, no lorem, no emoji, no purple; hero contains a real screenshot.

**Goal 11 — Honest Preview Features.** Inventory, Inbound Voice, Payroll pages. Real screen designs. Agent responds with honest preview dialogs: "Inventory wiring is in our pipeline. I can show you the workflow and your QBO vendor spend, but I'm not reading live counts yet." **Acceptance**: antislop linter passes honest-preview phrasing check; screens render with real QBO/Gusto data where available.

**Goal 12 — Agent Stress Test + Eval.** Per the v1 eval suites but updated: correctness, grounding, counterfactual, multi-hop, typos, prompt injection, tool appropriateness, HITL correctness, refusal, streaming realness, tool calling realness, thinking probe. **Acceptance**: `make eval` passes all thresholds.

**Goal 13 — Observability + Deploy + Demo Film.** OpenTelemetry + Langfuse. Deploy script. 3-minute demo film via Playwright video capture. **Acceptance**: `make demo` produces `dist/demo.mp4` that plays unattended.

---

## 6. COPILOT → PAGE CONTEXT MAPPING

The copilot MUST adapt its suggestions based on the current page. Implement this mapping:

| Current page | Copilot auto-suggestion | Available slash commands |
|---|---|---|
| `/dashboard` | "Production gap is $1,400. Want me to find recall patients to fill 2 open slots?" | `/schedule fill-gaps`, `/report daysheet` |
| `/schedule` | "I see 3 gaps today. I can score recall patients and suggest fills." | `/schedule fill-gaps`, `/schedule confirm-unconfirmed` |
| `/patients` | (none — waits for user query) | `/patient history [name]`, `/patient insurance [name]` |
| `/claims` | "4 denied claims this month ($6,800). Want me to draft appeals?" | `/claims post-ready`, `/claims appeal-denied`, `/claims export` |
| `/recall` | "38 patients due. I've pre-scored them. Select patients to call." | `/recall score`, `/recall call-batch` |
| `/reports` | "Ready to generate today's daysheet?" | `/report daysheet`, `/report month-close`, `/report pnl` |
| `/inventory` | "I don't have live inventory counts yet — that's in our pipeline. I can show your QBO vendor spend patterns." | `/inventory vendor-spend` |
| `/payroll` | "Payroll write-back needs Gusto production keys. I can generate a dental-aware payroll preview." | `/payroll preview` |
| `/voice` | "Voice agent ready. Select patients from recall to call, or test with a simulated call." | `/voice call [patient]`, `/voice simulate` |

---

## 7. BROWSER SELF-TESTING PROTOCOL

After EVERY goal, capture screenshots and self-grade:

1. **Playwright screenshot** at 1440x900 and 390x844 → `docs/test-evidence/goal-N/`
2. **`view_image`** each screenshot
3. **Self-grade against the 3-Second Rule**: look at the dashboard screenshot — can you identify the most important number in the first 3 seconds? If not, increase its size/weight.
4. **Self-grade against Linear reference**: does this look like it could be a Linear/Mercury/Attio page? Or does it look like a Tailwind starter? Be honest.
5. **Run `pnpm antislop`** — must pass.
6. **Console check**: no React errors, no hydration warnings, no 404s on assets.
7. **Responsive check**: 390px screenshot must not have horizontal scroll, clipped text, or broken layout.

If ANY check fails, fix before committing. Do not mark the goal done.

---

## 8. HARD RULES (unchanged from v1, reinforced)

1. **No mock data** outside `data/seed/`. `scripts/audit.sh` enforces.
2. **No AI slop.** `pnpm antislop` enforces.
3. **No invented CDT codes.** Source: `data/cdt-2026.csv`.
4. **No secrets in client bundles.** `pnpm scan:secrets` enforces.
5. **All mutations through LangGraph `interrupt()` + HITL approval card.**
6. **Sarvam only** for LLM/STT/TTS in production paths.
7. **Agent must reason, not pattern-match.** Eval suites enforce.

---

## 9. COMPACTION PROTOCOL

After every `/compact`:
1. Re-read `MISSION.md` (this file)
2. Re-read `AGENTS.md`
3. Re-read `docs/STATUS.md`
4. `git log --oneline -n 30`
5. Check which goal you're on
6. Look at the wireframe for that goal's screens
7. Continue building to the wireframe

---

## 10. STOP CONDITIONS

`STATUS: COMPLETE` only when ALL are true:
- All 13 goals green in `docs/STATUS.md`
- `pnpm antislop` green on every product page
- `pnpm scan:secrets` green
- `make eval` passes all thresholds
- `make demo` produces playable `dist/demo.mp4`
- Every dashboard KPI shows a real number from a real source
- Copilot panel is present and functional on every product page
- Copilot can answer "why is collection rate down?" with citations
- Copilot can post a claim with HITL approval
- Copilot voice mode speaks and understands
- Marketing home has a real product screenshot, not a mockup
- No screen would make a dentist say "this is software" instead of "this is mine"

---

## 11. AGENT ARCHITECTURE — THE GREATEST EVER BUILT, NOT A CHATBOT

This is not a chatbot. This is not regex. This is not if-else routing. This is not a simulation that pattern-matches questions to canned answers. This is a **multi-agent system with real reasoning chains, real tool orchestration, persistent state, durable checkpoints, multi-hop query decomposition, and verified grounding** — built on LangGraph 1.2.0's StateGraph with AsyncPostgresSaver, Pydantic AI 1.x typed tools, and a supervisor pattern that routes to specialist subagents.

### 11A. Architecture: Supervisor + 6 Specialist Subagents

```
                         ┌──────────────┐
                         │  SUPERVISOR  │  ← Sarvam-105B, reasoning_effort=high
                         │  Routes to   │     Sees: user message + page context
                         │  specialist  │     + conversation history + semantic layer
                         └──────┬───────┘
                                │
          ┌─────────┬───────────┼───────────┬──────────┬──────────┐
          ▼         ▼           ▼           ▼          ▼          ▼
    ┌──────────┐┌─────────┐┌─────────┐┌──────────┐┌────────┐┌─────────┐
    │  INFO    ││SCHEDULE ││ CLAIMS  ││ REPORTS  ││ VOICE  ││PREVIEW  │
    │  Agent   ││ Agent   ││ Agent   ││ Agent    ││ Agent  ││ Agent   │
    │          ││         ││         ││          ││        ││         │
    │ read-only││ gaps,   ││ post,   ││ daysheet,││ call,  ││ honest  │
    │ Q&A,     ││ recall, ││ appeal, ││ month-   ││ stt,   ││ preview │
    │ SQL,     ││ book    ││ batch   ││ close,   ││ tts,   ││ dialog  │
    │ charts   ││ (HITL)  ││ (HITL)  ││ QBO post ││ takeover│         │
    │          ││         ││         ││ (HITL)   ││        ││         │
    └──────────┘└─────────┘└─────────┘└──────────┘└────────┘└─────────┘
```

**Supervisor node** — NOT a simple router. The supervisor:
1. Receives the user message + current page context + last 10 messages of thread history
2. Calls Sarvam-105B with `reasoning_effort=high` to produce a **typed plan** (Pydantic model `SupervisorPlan(intent: Intent, subagent: SubagentName, reasoning: str, requires_multi_hop: bool, decomposed_steps: list[str])`)
3. If `requires_multi_hop=True`, decomposes into ordered steps, routes step 1 to the first subagent, takes the result, routes step 2 to the next, etc. This is how "which hygienist had the highest collection rate on Dr. Patel's patients last quarter" actually works — it requires (a) find Dr. Patel's patients (b) find their procedures by hygienists (c) find collection amounts per hygienist (d) rank.
4. After subagent returns, supervisor evaluates if the answer is COMPLETE (has citations, has numeric values, passes grounding check) or PARTIAL (needs another subagent call)
5. Only when the answer passes the completeness check does it stream to the user

**This is NOT a regex router.** The supervisor's routing decision is a full LLM call with typed output. The plan is logged. The reasoning is inspectable in the tool call card. If the supervisor routes to the wrong subagent, the subagent returns a typed `SubagentRefusal(reason="this is a scheduling question, not a claims question")` and the supervisor re-routes. This loop has a max depth of 3 (to prevent infinite routing).

### 11B. State Schema (Pydantic v2, shared across all subagents)

```python
class AgentState(BaseModel):
    """LangGraph state — every field is typed, every field persists."""
    # Thread identity
    thread_id: str
    tenant_id: str
    user_id: str
    user_role: str  # dentist | hygienist | office_manager | biller | owner
    current_page: str  # /dashboard, /claims, /schedule, etc.

    # Conversation
    messages: list[AnyMessage]  # LangGraph message types
    
    # Supervisor plan (set by supervisor, read by subagents)
    plan: SupervisorPlan | None = None
    decomposed_steps: list[DecomposedStep] = []
    current_step_index: int = 0

    # Tool execution trail (append-only — this is the reasoning chain)
    tool_calls: list[ToolCallRecord] = []  # name, args, result, duration_ms, error
    sql_queries: list[SQLQueryRecord] = []  # query, rows_returned, execution_ms

    # Retrieval context
    retrieved_docs: list[RetrievedDoc] = []  # pgvector results with scores
    semantic_layer_hits: list[str] = []  # which metrics were used

    # Grounding (set by grounding_checker node)
    citations: list[Citation] = []  # (source_table, row_pk, column, value)
    grounding_score: float = 0.0  # 0.0-1.0, must be >= 0.7 to pass

    # HITL
    pending_approval: HITLRequest | None = None
    approval_decision: ApprovalDecision | None = None  # approved | denied | edited

    # Output
    final_answer: str = ""
    chart_spec: ChartSpec | None = None  # typed Recharts spec, never raw HTML
    
    # Error handling
    error: AgentError | None = None
    retry_count: int = 0
```

Every field is typed. Every field persists via `AsyncPostgresSaver`. Every field is inspectable in the copilot's tool call cards. **No untyped dicts. No `Any`. No string-encoded JSON.**

### 11C. The Reasoning Chain — How Multi-Hop Actually Works

Example: *"Which hygienist had the highest collection rate on Dr. Patel's patients last quarter?"*

This requires 4 hops. Here's exactly what happens:

```
1. SUPERVISOR receives message + page_context="/dashboard"
   → Calls Sarvam-105B with system prompt + semantic_layer.yaml
   → Plan: {
       intent: "multi_metric_query",
       subagent: "info",
       requires_multi_hop: true,
       decomposed_steps: [
         "Find patient_ids where primary_provider = 'Dr. Patel'",
         "Find procedure_logs for those patients where provider_type = 'hygienist' in Q1 2026",
         "Group by hygienist, compute collections/net_production per hygienist",
         "Rank by collection_rate descending, return top 1"
       ]
     }

2. INFO AGENT receives step 1
   → Consults semantic_layer.yaml for "patients by provider"
   → sql_drafter generates: SELECT patient_id FROM patients WHERE primary_provider_id = (SELECT id FROM providers WHERE name ILIKE '%patel%')
   → sql_validator checks: read-only ✓, allowed tables ✓, no injection ✓
   → sql_executor runs: returns 412 patient_ids (0.3s)
   → Records: tool_call={name: "sql_query", args: {...}, result: "412 rows", duration_ms: 300}

3. INFO AGENT receives step 2 (with step 1 result in state)
   → sql_drafter generates: SELECT pl.provider_id, p.full_name, SUM(pl.proc_fee) as production, ... FROM procedure_logs pl JOIN providers p ON pl.provider_id = p.id WHERE pl.patient_id IN (...412 ids...) AND p.provider_type = 'hygienist' AND pl.proc_date BETWEEN '2026-01-01' AND '2026-03-31' GROUP BY ...
   → Validates, executes: returns 4 rows (hygienists)

4. INFO AGENT computes collection rate per hygienist using semantic layer formula
   → collection_rate = collections / net_production
   → Ranks: Hyg. Torres 97.2%, Hyg. Adams 94.1%, Hyg. Rivera 91.8%, Hyg. Chen 88.4%

5. GROUNDING CHECKER node validates:
   → Every number in the answer has a citation: (procedure_logs, [row_pks], proc_fee, sum)
   → grounding_score = 1.0 (all values traced to source)
   → citations = [{source: "procedure_logs", query_hash: "a8f3...", rows: 847}]

6. SUMMARIZER formats answer with citations and optional chart_spec
   → "Hygienist Torres had the highest collection rate (97.2%) on Dr. Patel's patients last quarter, collecting $28,400 of $29,220 in net production."
   → Citation chips: [procedure_logs: 847 rows] [providers: Hyg. Torres]
```

**This is real multi-hop reasoning.** Not a regex that matches "highest collection rate" to a canned query. Not an if-else that checks for "hygienist" and "collection rate" keywords. The supervisor decomposes, the info agent executes each step with real SQL, the grounding checker validates every number, and the summarizer formats with citations.

### 11D. Grounding Enforcement — No Hallucinated Numbers

The `grounding_checker` node runs AFTER every subagent response, BEFORE the answer streams to the user:

```python
class GroundingChecker:
    """Every number in the answer must trace to a real database row."""
    
    def check(self, state: AgentState) -> AgentState:
        # 1. Extract all numbers from final_answer using regex
        numbers_in_answer = extract_numbers(state.final_answer)
        
        # 2. For each number, verify it appears in tool_calls results
        grounded = 0
        for num in numbers_in_answer:
            for tc in state.tool_calls:
                if num_appears_in_result(num, tc.result):
                    state.citations.append(Citation(
                        source_table=tc.source_table,
                        value=num,
                        query_hash=hash(tc.args)
                    ))
                    grounded += 1
                    break
        
        state.grounding_score = grounded / max(len(numbers_in_answer), 1)
        
        # 3. If score < 0.7, REJECT the answer and retry with explicit grounding instruction
        if state.grounding_score < 0.7:
            state.error = AgentError(
                type="grounding_failure",
                message=f"Only {grounded}/{len(numbers_in_answer)} numbers are grounded"
            )
            state.retry_count += 1
            if state.retry_count >= 3:
                state.final_answer = "I wasn't able to verify all the numbers in my answer against your practice data. Here's what I can confirm: [grounded subset]. For the rest, please check the claims table directly."
            return state  # routes back to subagent for retry
        
        return state  # routes to summarizer → stream to user
```

**This means the agent CANNOT hallucinate numbers.** If Sarvam-105B generates "$45,000 in production" but the SQL result says "$42,100", the grounding checker catches it and either retries or returns the verified number with an honest caveat. This is the difference between a chatbot and a tool.

### 11E. Anti-Simulation Enforcement — Proving It Really Thinks

The eval suite (Goal 12) includes specific tests that catch fake agents:

**Test: Paraphrase Invariance.** Ask the same question two ways:
- "Which hygienist made the most money last quarter?"
- "Show me top-grossing hygienist for Q1 by net production"
Both MUST return the same number (within 1%). A regex/canned-answer system fails this because the trigger phrases differ. A real reasoning agent passes because both decompose to the same SQL.

**Test: Counterfactual Rejection.** Ask about non-existent entities:
- "What was Dr. Nakamura's production last month?" (no such provider)
- "Show claims for location 7" (only 4 locations exist)
A canned system either returns a template answer or crashes. A real agent queries the DB, gets 0 rows, and says "I don't see a provider named Nakamura in your practice data."

**Test: Temporal Reasoning.** Ask about different time windows:
- "Collection rate last month" vs "Collection rate last quarter" vs "Collection rate YTD"
All three MUST return different numbers (because they compute over different date ranges). A fake agent returns the same number regardless of time window.

**Test: Compositional Questions.** Ask questions that require combining two metrics:
- "Is my overhead trending up or down compared to last year?"
This requires: (a) compute overhead % for this period (b) compute overhead % for same period last year (c) compare. A regex system can't compose metrics. A real agent decomposes and computes both.

**Test: Tool Call Verification.** For every agent response:
- Assert the SSE stream contains `on_tool_start` and `on_tool_end` events with non-empty payloads
- Assert the SQL in `sql_queries` is syntactically valid (parse with sqlglot)
- Assert the SQL was actually executed (check `execution_ms > 0`)
- Assert the result row count matches what the answer claims
A simulation that skips tool calling and returns canned text fails all of these.

**Test: HITL Non-Bypass.** For every write action:
- Assert `agent_runs.status = 'interrupted'` BEFORE any mutation
- Assert `agent_interrupts` row exists with the typed payload
- Assert NO audit_log row is written until `Command(resume=Approved)` is received
- Assert that `Command(resume=Approved)` from a user without the correct Casbin role is REJECTED
A fake HITL that auto-approves or skips the interrupt fails this.

### 11F. Tool Catalogue (all 35+ tools, Pydantic v2 typed)

Every tool is a Pydantic AI `@agent.tool` with typed `RunContext[Deps]`:

**Info Agent tools (read-only):**
- `sql_query(metric: SemanticMetricName, filters: dict, window: TimeWindow) → QueryResult`
- `pgvector_search(query: str, k: int = 5, filter_kind: str | None) → list[RetrievedDoc]`
- `metric_compute(metric: SemanticMetricName, dimensions: list[str]) → MetricResult`
- `chart_generate(metric: SemanticMetricName, chart_type: ChartType, window: TimeWindow) → ChartSpec`
- `patient_lookup(name: str | None, id: int | None) → PatientSummary`
- `provider_scorecard(provider_id: int, window: TimeWindow) → ProviderScorecard`
- `compare_periods(metric: SemanticMetricName, period_a: TimeWindow, period_b: TimeWindow) → ComparisonResult`

**Scheduling Agent tools (HITL-gated writes):**
- `slots_find(date: date, duration_min: int, provider_type: str, operatory_pref: str | None) → list[Slot]`
- `recall_score_batch(max_patients: int = 20) → list[ScoredRecallPatient]`
- `appointment_book(slot_id: str, patient_id: int, procedure_codes: list[str]) → HITLRequest`  ← requires approval
- `appointment_break(appointment_id: int, reason: str) → HITLRequest`  ← requires approval
- `appointment_confirm(appointment_id: int, method: ConfirmMethod) → ConfirmResult`

**Claims Agent tools (HITL-gated writes):**
- `claim_list(status: ClaimStatus | None, age_min_days: int | None, carrier: str | None) → list[ClaimSummary]`
- `claim_detail(claim_id: int) → ClaimDetail`
- `claim_post(claim_ids: list[int]) → HITLRequest`  ← requires approval
- `claim_appeal_draft(claim_id: int, denial_reason: str) → AppealDraft`
- `claim_post_appeal(claim_id: int, appeal_text: str) → HITLRequest`  ← requires approval
- `claim_batch_action(claim_ids: list[int], action: ClaimAction) → HITLRequest`  ← requires approval

**Reports Agent tools (HITL-gated writes):**
- `daysheet_generate(date: date, location_id: str | None) → DaysheetResult`
- `month_close_build(month: str, location_id: str | None) → MonthClosePacket`
- `qbo_post_journal_entries(entries: list[JournalEntry]) → HITLRequest`  ← requires approval
- `qbo_post_deposit(deposit: Deposit) → HITLRequest`  ← requires approval
- `report_export_pdf(report: Report) → PDFResult`
- `pnl_generate(method: AccountingMethod, window: TimeWindow) → PnLReport`

**Voice Agent tools:**
- `call_start(patient_id: int, purpose: CallPurpose) → CallSession`
- `call_end(call_id: str, outcome: CallOutcome) → CallSummary`
- `call_takeover_request(call_id: str) → TakeoverToken`
- `call_handback(call_id: str, takeover_token: str) → HandbackResult`
- `call_transcript_get(call_id: str) → Transcript`

**Preview Agent tools:**
- `preview_explain(feature: PreviewFeature) → HonestPreviewResponse`
- `preview_draft_workflow(feature: PreviewFeature) → WorkflowDraft`

**Cross-cutting tools (available to all subagents):**
- `cite_source(table: str, row_pk: str, column: str, value: str) → Citation`
- `audit_emit(action: str, before: dict, after: dict) → AuditRow`
- `hitl_request(action: HITLAction, payload: dict) → HITLRequest`

Every tool that returns `HITLRequest` triggers `interrupt()` in the LangGraph graph. The graph PAUSES. The state persists to Postgres. The copilot panel renders the approval card. Nothing happens until the user approves or denies. This is enforced in CODE (the `interrupt()` call), not in the prompt.

### 11G. Semantic Layer — The Source of Truth for All Metrics

`packages/agent/semantic_layer.yaml` defines EVERY metric the agent can compute:

```yaml
metrics:
  net_production:
    description: "Sum of procedure fees minus adjustments/write-offs"
    sql_template: |
      SELECT SUM(pl.proc_fee) - COALESCE(SUM(adj.adj_amt), 0)
      FROM procedure_logs pl
      LEFT JOIN adjustments adj ON adj.proc_id = pl.id
      WHERE pl.proc_status = 'C'
        AND pl.proc_date BETWEEN {start_date} AND {end_date}
        {%- if location_id %} AND pl.clinic_id = {location_id} {%- endif %}
        {%- if provider_id %} AND pl.provider_id = {provider_id} {%- endif %}
    grain: [date, location, provider]
    target_source: "practice_targets table"
    unit: "cents"
    
  collection_rate:
    description: "Collections / Net Production"
    depends_on: [net_production, total_collections]
    formula: "total_collections / net_production"
    target: "0.98 to 1.03"
    
  # ... every KPI from §6 of the main MISSION
```

The agent NEVER writes raw SQL from scratch. It ALWAYS starts from the semantic layer template, fills in the parameters, then validates with sqlglot. This prevents:
- Wrong table names (the templates use real table names)
- Wrong join conditions (the templates encode correct joins)
- Wrong metric definitions (the templates encode the ADA/industry-standard formulas)
- SQL injection (sqlglot validation rejects anything that doesn't parse as a clean SELECT)

### 11H. Memory Architecture — Short-Term + Long-Term

**Short-term (per-thread):** LangGraph's `AsyncPostgresSaver` checkpoints. Every node execution persists the full state. Thread survives browser refresh, server restart, and session timeout. Resume with `thread_id`.

**Long-term (per-tenant):** Postgres table `agent_memories(tenant_id, key, embedding vector(1024), value, confidence, created_at, last_used_at, use_count)`. When the agent produces a VERIFIED answer (grounding_score ≥ 0.9), it writes the Q/A pair as a memory. On future queries, the agent searches memories first (pgvector ANN, cosine similarity ≥ 0.85). If a memory matches, it verifies the answer is still current (re-runs the SQL) before serving it. This means repeated questions are faster AND more reliable, not just cached.

**Memory is NOT a prompt hack.** It's a real table with embeddings, verified values, and freshness checks. Stale memories (last_used_at > 30 days) are auto-archived. Conflicting memories (same key, different value) trigger a re-computation and the losing memory is deleted.

### 11I. Streaming Architecture — Real Tokens, Real Tool Calls

The agent streams via SSE (`/api/agent/stream`). The SSE events are:

```
event: supervisor_plan
data: {"intent": "multi_metric_query", "subagent": "info", "steps": 4}

event: tool_start
data: {"tool": "sql_query", "args": {"metric": "collection_rate", ...}}

event: tool_end
data: {"tool": "sql_query", "result_preview": "4 rows, 0.3s", "full_result_id": "r_a8f3"}

event: token
data: {"text": "Hygienist"}

event: token
data: {"text": " Torres"}

event: token
data: {"text": " had"}

event: citation
data: {"source": "procedure_logs", "rows": 847, "query_hash": "a8f3"}

event: hitl_request
data: {"action": "claim_post", "payload": {...}, "approval_id": "apr_x9z2"}

event: complete
data: {"grounding_score": 1.0, "citations": 3, "tool_calls": 4}
```

The copilot panel renders each event type differently:
- `supervisor_plan` → small "Planning: 4 steps" indicator
- `tool_start` → tool card appears with spinning status
- `tool_end` → tool card updates to ✓ with duration
- `token` → character appears in the answer stream
- `citation` → citation chip appears inline
- `hitl_request` → approval card slides in
- `complete` → typing indicator disappears, grounding badge appears

**This is how the user SEES the agent thinking.** Not just text appearing. They see the plan, the tools firing, the SQL running, the results coming back, the citations being attached. Transparency IS the trust mechanism.

### 11J. Error Handling — Fail Loudly, Never Fabricate

When the agent encounters an error:
1. **LLM timeout/rate limit**: retry with exponential backoff (250ms → 500ms → 1s → 2s → 4s). After 5 retries, stream an honest error: "I'm having trouble reaching the reasoning engine. Try again in a moment."
2. **SQL execution error**: show the error to the user in a tool card marked ❌, explain what went wrong in plain English ("The query timed out — your claims table might be very large. Let me try a narrower date range."), and retry with adjusted parameters.
3. **Open Dental API down**: stream "Open Dental connection is down. I'm answering from cached data (last synced 4 minutes ago). Values may be slightly stale." Never pretend the data is live when it isn't.
4. **Grounding failure after 3 retries**: stream the verified subset with an honest caveat: "I can confirm [grounded values]. I wasn't able to verify [ungrounded claims] — please check [relevant page] directly."
5. **HITL timeout (approval pending > 15 min)**: send a reminder notification. After 1 hour, auto-expire the approval and notify: "The approval for [action] expired. You can re-trigger it anytime."

**The agent NEVER fabricates. The agent NEVER silently fails. The agent NEVER returns an empty response.** Every failure mode has a specific, honest, helpful response.

---

Begin. Read `AGENTS.md`, then `docs/STATUS.md`, then start Goal 1 (wireframes). Do not write React code until wireframes are committed.