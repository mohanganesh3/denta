import { PageShell } from "../../marketing-components";

export default function PrivacyPage() {
  return (
    <PageShell>
      <main className="page-shell legal-copy">
        <p className="eyebrow">Legal</p>
        <h1 className="page-title">Privacy</h1>
        <p>
          Denta Clone uses synthetic practice data for this build. Production architecture keeps
          tenant data scoped by role, redacts sensitive fields from telemetry, and avoids client
          exposure of server secrets.
        </p>
        <p>
          Browser surfaces receive only the data needed for the current view. Server logs are
          designed for operational debugging, not patient browsing.
        </p>
      </main>
    </PageShell>
  );
}
