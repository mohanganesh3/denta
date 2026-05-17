import { Button } from "@denta/ui";

const integrationNames = ["Dentrix", "QuickBooks", "Gusto"] as const;

export default function HomePage() {
  return (
    <main className="site-shell">
      <section className="hero" aria-labelledby="hero-title">
        <div className="eyebrow">Dental practice intelligence</div>
        <h1 id="hero-title">Know your practice. Grow your practice.</h1>
        <p className="hero-copy">Accounting. Payroll. Clinical. All in one place.</p>
        <div className="actions">
          <Button href="/login">Open workspace</Button>
          <Button href="/products/agent" intent="secondary">
            See agent
          </Button>
        </div>
      </section>
      <section className="trust-strip" aria-label="Integrations">
        {integrationNames.map((name) => (
          <span key={name} className="wordmark">
            {name}
          </span>
        ))}
      </section>
      <section className="anchors" aria-label="Product areas">
        <a href="/products/analytics">Analytics</a>
        <a href="/products/agent">Agent</a>
        <a href="/products/voice">Voice</a>
      </section>
    </main>
  );
}
