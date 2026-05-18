export const siteLinks = [
  { href: "/", label: "Home" },
  { href: "/products/analytics", label: "Analytics" },
  { href: "/products/agent", label: "Agent" },
  { href: "/products/voice", label: "Voice" },
  { href: "/pricing", label: "Pricing" },
  { href: "/blog", label: "Blog" }
] as const;

export const integrationMarks = ["Open Dental", "QuickBooks", "Gusto"] as const;

export type ProductSlug = "analytics" | "agent" | "voice";

export const products: Record<
  ProductSlug,
  {
    eyebrow: string;
    title: string;
    deck: string;
    proof: string[];
    stats: Array<{ label: string; value: string }>;
  }
> = {
  analytics: {
    eyebrow: "Analytics",
    title: "A practice dashboard that starts with the ledger, not a slide deck.",
    deck:
      "Denta pulls accounting, payroll, clinical, claims, and schedule data into one operating view. Owners see production, collections, case acceptance, hygiene, and AR without building spreadsheets after work.",
    proof: [
      "KPI cards cite the source query behind every number.",
      "Provider scorecards compare production per visit, production per hour, and hygiene reappointment rate.",
      "AR aging separates insurance follow-up from patient balance work."
    ],
    stats: [
      { label: "Core systems", value: "3" },
      { label: "KPI families", value: "14" },
      { label: "Refresh target", value: "15m" }
    ]
  },
  agent: {
    eyebrow: "Agent",
    title: "Ask the question the way an owner asks it.",
    deck:
      "The agent turns operational questions into governed SQL, retrieval, and chart specs. Numeric answers must come from tool results, and every write intent pauses for approval before anything changes.",
    proof: [
      "Read-only answers are grounded in tenant-scoped database rows.",
      "Tool-call cards show arguments, status, and cited records.",
      "Claim posting and schedule changes require a human approval diff."
    ],
    stats: [
      { label: "Write path", value: "HITL" },
      { label: "Planner", value: "105B" },
      { label: "Router", value: "30B" }
    ]
  },
  voice: {
    eyebrow: "Voice",
    title: "A front-desk voice layer for recall and rescheduling.",
    deck:
      "The voice product uses browser audio, server-side Sarvam speech streams, and the same agent thread as chat. Barge-in stops playback when the patient starts talking.",
    proof: [
      "The browser never receives the Sarvam key.",
      "Voice answers reuse the same citations and approval state as chat.",
      "Network drops surface a visible recovery banner instead of silent failure."
    ],
    stats: [
      { label: "Mic stream", value: "16k" },
      { label: "First audio goal", value: "<2s" },
      { label: "Barge-in goal", value: "200ms" }
    ]
  }
};

export const blogPosts = [
  {
    slug: "collection-rate-is-an-operating-system",
    title: "Collection Rate Is an Operating System",
    date: "2026-05-01",
    excerpt:
      "A high collection rate is not a billing-team trophy. It is the result of clean eligibility checks, fast posting, and claims work that starts before the statement run.",
    body: [
      "Most practices review collections after the month closes. By then, the real work has already happened or gone missing.",
      "The useful view pairs net production with collections, write-offs, payer lag, and patient balances. That turns a single percentage into a queue of work.",
      "Denta treats collection rate as an operating metric because the owner needs to know which part of the system moved, not just whether the final number looks healthy."
    ]
  },
  {
    slug: "hygiene-reappointment-is-capacity-planning",
    title: "Hygiene Reappointment Is Capacity Planning",
    date: "2026-05-03",
    excerpt:
      "The hygiene schedule is the earliest signal for next quarter's production, doctor exams, and restorative treatment flow.",
    body: [
      "When hygiene patients leave without the next visit scheduled, the practice has created future phone work and future idle chair time.",
      "A useful dashboard shows the patient, hygienist, due window, last visit, and open family balance together. That lets the front desk call with context.",
      "The target is not busyness. The target is a schedule that keeps preventive care, diagnosis, and treatment planning connected."
    ]
  },
  {
    slug: "why-dental-reporting-feels-late",
    title: "Why Dental Reporting Feels Late",
    date: "2026-05-05",
    excerpt:
      "Dental software still makes owners reconcile clinical work, payroll, and accounting after the fact. That is a design failure.",
    body: [
      "The practice already knows what happened: the schedule ran, procedures posted, claims went out, and payroll closed.",
      "The problem is that those events live in different systems with different names for the same economic reality.",
      "Good reporting should feel like a morning huddle with receipts. It should show the number, the work queue behind it, and the owner of the next action."
    ]
  },
  {
    slug: "claims-need-approval-not-autopilot",
    title: "Claims Need Approval, Not Autopilot",
    date: "2026-05-07",
    excerpt:
      "Insurance automation should reduce clerical drag without hiding clinical and financial judgment from the team.",
    body: [
      "A claim can be ready, incomplete, downcoded, or paid with a balance. Each state needs a different action and a different reviewer.",
      "That is why Denta's write path is approval-first. The system can propose the action and show the before-after diff, but a person owns the final release.",
      "The best automation is boring: fewer missed attachments, fewer stale queues, and no surprise ledger changes."
    ]
  },
  {
    slug: "benchmarking-is-useful-only-when-it-is-nearby",
    title: "Benchmarking Is Useful Only When It Is Nearby",
    date: "2026-05-09",
    excerpt:
      "A benchmark should compare a practice to peers with similar shape, not to a national average that no operator can act on.",
    body: [
      "A single-location family practice and a four-location DSO do not need the same comparison set.",
      "Useful benchmarks normalize by provider mix, chair hours, payer mix, and location count. Then the owner can see which gap is real.",
      "The point is not ranking. The point is deciding which operating habit deserves attention this week."
    ]
  },
  {
    slug: "voice-agents-belong-after-the-data-layer",
    title: "Voice Agents Belong After the Data Layer",
    date: "2026-05-11",
    excerpt:
      "A phone agent that cannot see recall, appointments, balances, and approval state is just another script.",
    body: [
      "Patients do not call in clean database categories. They ask to move a visit, check a balance, or understand why insurance did not pay.",
      "Voice needs the same governed data access as chat. It also needs barge-in, visible recovery, and a hard boundary around protected actions.",
      "That is why Denta's voice layer sits on top of the agent thread instead of becoming a separate workflow."
    ]
  }
] as const;

export type BlogPost = (typeof blogPosts)[number];
