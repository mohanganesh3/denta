import { PageShell } from "../marketing-components";

export default function AboutPage() {
  return (
    <PageShell>
      <main className="page-shell">
        <section className="page-hero">
          <p className="eyebrow">About</p>
          <h1 className="page-title">Dental software should tell the truth before the month closes.</h1>
          <p className="page-deck">
            Practices already do the work. Denta exists because the systems around that work still
            make owners reconcile clinical activity, claims, payroll, and accounting by hand.
          </p>
        </section>
        <section className="split-section founder-letter">
          <div>
            <p className="eyebrow">Founder letter</p>
            <h2>The back office is where good practices lose time.</h2>
          </div>
          <div className="prose-block">
            <p>
              Dental teams are not short on effort. They are short on clean operating context. The
              doctor sees production. The biller sees claims. The office manager sees the schedule.
              The owner gets the story late.
            </p>
            <p>
              Denta is built for the owner who wants the whole story while there is still time to
              act. Not another export. Not another monthly packet. The actual work, tied to the
              actual numbers.
            </p>
          </div>
        </section>
      </main>
    </PageShell>
  );
}
