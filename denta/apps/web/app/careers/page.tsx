import { PageShell } from "../marketing-components";

export default function CareersPage() {
  return (
    <PageShell>
      <main className="page-shell">
        <section className="page-hero">
          <p className="eyebrow">Careers</p>
          <h1 className="page-title">Help build the operating system for dental practices.</h1>
          <p className="page-deck">
            The hardest work is not drawing dashboards. It is connecting messy practice data,
            approval workflows, and a product surface that busy teams will trust.
          </p>
        </section>
        <section className="plain-card wide-card">
          <p className="eyebrow">Open role</p>
          <h2>Co-Founder / CTO</h2>
          <p>
            Own the data layer, agent runtime, security model, and product craft. The right person
            wants to be judged by whether the demo survives real operator questions.
          </p>
          <a href="mailto:careers@example.com">Start a conversation</a>
        </section>
      </main>
    </PageShell>
  );
}
