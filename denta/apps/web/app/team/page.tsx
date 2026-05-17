import { PageShell } from "../marketing-components";

export default function TeamPage() {
  return (
    <PageShell>
      <main className="page-shell">
        <section className="page-hero">
          <p className="eyebrow">Team</p>
          <h1 className="page-title">Built close to dental operations.</h1>
          <p className="page-deck">
            This clone is intentionally founder-led in tone: direct, data-heavy, and skeptical of
            software that makes practice teams do duplicate work.
          </p>
        </section>
        <section className="plain-card wide-card">
          <p className="eyebrow">Operator</p>
          <h2>Kumar</h2>
          <p>
            Product, engineering, and demo owner for the practice intelligence build. The operating
            principle is simple: every number should connect to the row that created it.
          </p>
        </section>
      </main>
    </PageShell>
  );
}
