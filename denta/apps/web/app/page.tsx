import { Button } from "@denta/ui";
import { IntegrationStrip, MarketingFooter, MarketingNav } from "./marketing-components";

export default function HomePage() {
  return (
    <>
      <MarketingNav />
      <main className="site-shell">
        <section className="hero" aria-labelledby="hero-title">
          <div className="eyebrow">Dental practice intelligence</div>
          <h1 id="hero-title">Know your practice. Grow your practice.</h1>
          <p className="hero-copy">
            All of your practice data in one place, automatically. Accounting. Payroll. Clinical.
            Claims. Schedule. One operating view.
          </p>
          <div className="actions">
            <Button href="/login">Open workspace</Button>
            <Button href="/products/agent" intent="secondary">
              See agent
            </Button>
          </div>
        </section>
        <IntegrationStrip />
        <section className="anchors" aria-label="Product areas">
          <a href="/products/analytics">Analytics</a>
          <a href="/products/agent">Agent</a>
          <a href="/products/voice">Voice</a>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
