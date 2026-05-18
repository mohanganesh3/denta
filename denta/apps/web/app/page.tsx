import { Button } from "@denta/ui";
import { IntegrationStrip, MarketingFooter, MarketingNav } from "./marketing-components";
import styles from "./marketing-home.module.css";

const agentEvents = [
  {
    detail: "ReportingAgent routes the question to the semantic layer.",
    label: "supervisor_plan"
  },
  {
    detail: "daysheet_generate reads ledger rows and procedure logs.",
    label: "tool_start"
  },
  {
    detail: "report_export_pdf returns the accounting packet source.",
    label: "tool_end"
  },
  {
    detail: "Citation chips point to the report run and source query hash.",
    label: "citation"
  }
] as const;

const automationCards = [
  {
    cta: "Learn more",
    href: "/claims",
    label: "Insurance claims",
    text: "Auto-post ready claims, track denials, and draft appeals with approval before release."
  },
  {
    cta: "Learn more",
    href: "/recall",
    label: "Scheduling",
    text: "Fill open chair time from recall, score patients, and book only after HITL approval."
  },
  {
    cta: "Learn more",
    href: "/reports",
    label: "Reports",
    text: "Daysheet, month-close packet, and QBO posting proposal from source rows."
  },
  {
    cta: "Learn more",
    href: "/voice",
    label: "Voice agent",
    text: "Outbound recall calls, rescheduling, takeover, transcripts, and VoiceConfirm approval."
  },
  {
    cta: "Join waitlist",
    href: "/inventory",
    label: "Inventory preview",
    text: "QBO vendor spend first. Live operatory counts stay labeled as pipeline wiring."
  },
  {
    cta: "Join waitlist",
    href: "/payroll",
    label: "Payroll preview",
    text: "Gusto demo reads and dental-aware run review, with posting gated."
  }
] as const;

export default function HomePage() {
  return (
    <>
      <MarketingNav />
      <main className={styles.home}>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <div className="eyebrow">Dental practice intelligence</div>
            <h1 id="hero-title">Know your practice. Grow your practice.</h1>
            <p>
              Clinical, accounting, and payroll data in one place, with an agent that can explain
              the numbers, draft the work, and pause for approval before every write.
            </p>
            <div className={styles.actions}>
              <Button href="/login">Get started</Button>
              <Button href="/dashboard" intent="secondary">
                See the dashboard
              </Button>
            </div>
          </div>
          <figure className={styles.screenshot}>
            <img
              alt="Denta dashboard with source-backed KPI cards, production trend, provider scorecards, schedule gaps, and claims queues"
              src="/marketing-dashboard.png"
            />
            <figcaption>Captured from the running dashboard against source-backed KPI APIs.</figcaption>
          </figure>
        </section>

        <section className={styles.connected} aria-label="Connected systems">
          <span>Connected to</span>
          <IntegrationStrip />
        </section>

        <section className={styles.demoStrip} aria-labelledby="agent-demo-title">
          <div>
            <p className="eyebrow">Agent demo strip</p>
            <h2 id="agent-demo-title">"Show me last month's P and L"</h2>
            <p>
              The answer is a replay of the real agent contract: supervisor plan, typed tools,
              citations, and a grounded summary. No number appears without a source.
            </p>
          </div>
          <ol className={styles.eventList}>
            {agentEvents.map((event) => (
              <li key={event.label}>
                <span>{event.label}</span>
                <strong>{event.detail}</strong>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.automations} aria-labelledby="automations-title">
          <div className={styles.sectionHeader}>
            <p className="eyebrow">What Denta automates</p>
            <h2 id="automations-title">The operating work behind the dashboard.</h2>
          </div>
          <div className={styles.cardGrid}>
            {automationCards.map((card) => (
              <a href={card.href} key={card.label}>
                <span>{card.label}</span>
                <p>{card.text}</p>
                <strong>{card.cta}</strong>
              </a>
            ))}
          </div>
        </section>

        <section className={styles.pricingBand} aria-label="Pricing preview">
          <a href="/pricing">Basic</a>
          <a href="/pricing">Pro</a>
          <a href="/pricing">Custom</a>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
