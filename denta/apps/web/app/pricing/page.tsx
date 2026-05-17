import { PageShell } from "../marketing-components";

const plans = [
  {
    name: "Basic",
    price: "Free",
    details: "Dashboards, insurance analytics, treatment insights, and doctor scorecards."
  },
  {
    name: "Pro",
    price: "Team",
    details: "Benchmarking, anonymous data-sharing groups, and multi-location reporting."
  },
  {
    name: "Custom",
    price: "Partner",
    details: "Dedicated account lead, SLA, custom KPI definitions, and operating reviews."
  }
] as const;

export default function PricingPage() {
  return (
    <PageShell>
      <main className="page-shell">
        <section className="page-hero">
          <p className="eyebrow">Pricing</p>
          <h1 className="page-title">Start with the dashboard. Add the operating layer when ready.</h1>
          <p className="page-deck">
            The plan shape mirrors how practices buy: one owner, one growing team, or a DSO that
            needs deeper service and custom metrics.
          </p>
        </section>
        <section className="card-grid" aria-label="Plans">
          {plans.map((plan) => (
            <article className="plain-card" key={plan.name}>
              <p className="eyebrow">{plan.name}</p>
              <h2>{plan.price}</h2>
              <p>{plan.details}</p>
              <a href="/login">Choose {plan.name}</a>
            </article>
          ))}
        </section>
      </main>
    </PageShell>
  );
}
