import { PageShell } from "../../marketing-components";

export default function SecurityPage() {
  return (
    <PageShell>
      <main className="page-shell legal-copy">
        <p className="eyebrow">Legal</p>
        <h1 className="page-title">Security</h1>
        <p>
          The security model starts with tenant-scoped queries, Argon2id password storage, short
          access tokens, refresh cookies, Casbin role checks, and append-only audit events.
        </p>
        <p>
          Sarvam credentials remain server-side. Voice traffic is proxied through the API so the
          browser never handles upstream speech keys.
        </p>
      </main>
    </PageShell>
  );
}
