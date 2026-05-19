import { Button } from "@denta/ui";
import { IntegrationStrip, MarketingFooter, MarketingNav } from "./marketing-components";
import styles from "./marketing-home.module.css";

const agentEvents = [
  {
    detail: "Finds the claims, schedule, recall, and ledger rows behind the question.",
    label: "Reads source data"
  },
  {
    detail: "Shows the tool calls and citations before giving a number.",
    label: "Explains its work"
  },
  {
    detail: "Drafts the appeal, booking, report, or journal entry for review.",
    label: "Prepares the fix"
  },
  {
    detail: "Waits for approval before anything changes in Open Dental or QuickBooks.",
    label: "Pauses for approval"
  }
] as const;

const leakCards = [
  {
    cta: "Recover denied claims",
    href: "/claims",
    label: "$30K/year",
    title: "Unworked denials",
    text:
      "Denta finds denied claims, groups the reason, drafts the appeal packet, and asks before release."
  },
  {
    cta: "Fill chair time",
    href: "/recall",
    label: "$25K/year",
    title: "Open chair time",
    text:
      "Cancellations become a ranked recall queue with value, likelihood to book, and one approval path."
  },
  {
    cta: "Catch missed charges",
    href: "/reports",
    label: "$50K/year",
    title: "Billing mistakes",
    text:
      "The agent checks completed appointments against posted procedures before the day is closed."
  },
  {
    cta: "Call recall patients",
    href: "/voice",
    label: "$20K/year",
    title: "Recall drop-off",
    text:
      "Denta scores overdue patients, runs supervised outbound calls, and books only after approval."
  }
] as const;

export default function HomePage() {
  return (
    <>
      <MarketingNav />
      <main className={styles.home}>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <div className="eyebrow">Dental revenue agent</div>
            <h1 id="hero-title">Your practice is losing $80,000 a year to admin work.</h1>
            <p>
              Denta watches practice data, catches revenue leaks, and does the insurance,
              scheduling, recall, and reporting work with approval before every write.
            </p>
            <div className={styles.actions}>
              <Button href="/login">See it work</Button>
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
            <figcaption>
              Real dashboard capture: production gap, denied claims, recall opportunity, and the
              right-side agent panel.
            </figcaption>
          </figure>
        </section>

        <section className={styles.connected} aria-label="Connected systems">
          <span>Connected to</span>
          <IntegrationStrip />
        </section>

        <section className={styles.leaks} aria-labelledby="leaks-title">
          <div className={styles.sectionHeader}>
            <p className="eyebrow">What Denta catches</p>
            <h2 id="leaks-title">The money that disappears while everyone is busy.</h2>
          </div>
          <div className={styles.leakGrid}>
            {leakCards.map((card) => (
              <a href={card.href} key={card.title}>
                <span>{card.label}</span>
                <strong>{card.title}</strong>
                <p>{card.text}</p>
                <em>{card.cta}</em>
              </a>
            ))}
          </div>
        </section>

        <section className={styles.demoStrip} aria-labelledby="agent-demo-title">
          <div>
            <p className="eyebrow">Agent at work</p>
            <h2 id="agent-demo-title">"Why is collection rate down?"</h2>
            <p>
              A dentist should see the reasoning, not a black box. Denta shows the patient,
              claim, and payment evidence, the work it is preparing, and the approval gate before it acts.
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

        <section className={styles.pricingBand} aria-label="Pricing preview">
          <a href="/pricing">
            <span>Solo</span>
            <strong>Free forever</strong>
          </a>
          <a href="/pricing">
            <span>Pro</span>
            <strong>$149/mo</strong>
          </a>
          <a href="/pricing">
            <span>DSO</span>
            <strong>Custom</strong>
          </a>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
