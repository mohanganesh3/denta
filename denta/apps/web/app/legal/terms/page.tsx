import { PageShell } from "../../marketing-components";

export default function TermsPage() {
  return (
    <PageShell>
      <main className="page-shell legal-copy">
        <p className="eyebrow">Legal</p>
        <h1 className="page-title">Terms</h1>
        <p>
          This project is a demonstration build for dental practice intelligence workflows. It is
          not a clinical decision system and does not provide clinical advice.
        </p>
        <p>
          Any action that affects claims, appointments, ledger entries, recall, or patient
          communication requires human approval in the product workflow.
        </p>
      </main>
    </PageShell>
  );
}
