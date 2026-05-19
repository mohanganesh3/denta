import { ProductPageShell } from "../ProductPageShell";

export const metadata = {
  title: "Settings | Denta"
};

const integrations = [
  {
    detail: "Seeded Open Dental-style practice cache used for this demo.",
    name: "Practice data",
    status: "local database"
  },
  {
    detail: "Journal-entry proposals stay paused for approval before posting.",
    name: "QuickBooks sandbox",
    status: "local mode"
  },
  {
    detail: "Sarvam LLM, STT, and TTS paths are server-side only.",
    name: "Sarvam",
    status: "live"
  }
];

const users = [
  { email: "owner@north-park-dental.test", name: "Sara Chen", role: "Owner" },
  { email: "office.manager@north-park-dental.test", name: "Priya Patel", role: "Office manager" },
  { email: "biller@north-park-dental.test", name: "Claims desk", role: "Biller" },
  { email: "front.desk@north-park-dental.test", name: "Front desk", role: "Scheduler" }
];

export default function SettingsPage() {
  return (
    <ProductPageShell
      currentPath="/settings"
      title="Settings"
      description="Practice identity, integration state, users, and approval rules."
    >
      <div style={{ display: "grid", gap: 16 }}>
        <section className="denta-card" style={{ display: "grid", gap: 12 }}>
          <div>
            <span className="product-eyebrow">Integration status</span>
            <h2 style={{ fontSize: 18, margin: "4px 0 0" }}>Connected systems</h2>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {integrations.map((integration) => (
              <article
                key={integration.name}
                style={{
                  alignItems: "center",
                  border: "1px solid var(--line-1)",
                  borderRadius: "var(--radius-sm)",
                  display: "grid",
                  gap: 12,
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  minHeight: 48,
                  padding: "10px 12px"
                }}
              >
                <div>
                  <strong>{integration.name}</strong>
                  <p style={{ color: "var(--fg-1)", fontSize: 13, margin: "4px 0 0" }}>
                    {integration.detail}
                  </p>
                </div>
                <span className="denta-badge" data-tone="positive">
                  {integration.status} ✓
                </span>
              </article>
            ))}
          </div>
        </section>

        <section
          style={{
            display: "grid",
            gap: 12,
            gridTemplateColumns: "minmax(0, 0.8fr) minmax(0, 1.2fr)"
          }}
        >
          <article className="denta-card">
            <span className="product-eyebrow">Practice</span>
            <h2 style={{ fontSize: 18, margin: "4px 0 14px" }}>North Park Dental</h2>
            <dl style={{ display: "grid", gap: 10, margin: 0 }}>
              <SettingLine label="Location" value="Chicago, IL" />
              <SettingLine label="Demo date" value="May 22, 2026" />
              <SettingLine label="Daily target" value="$9,620" />
              <SettingLine label="Approval model" value="Owner or office manager" />
            </dl>
          </article>

          <article className="denta-card">
            <span className="product-eyebrow">Users</span>
            <h2 style={{ fontSize: 18, margin: "4px 0 14px" }}>Team access</h2>
            <div style={{ display: "grid", gap: 8 }}>
              {users.map((user) => (
                <article
                  key={user.email}
                  style={{
                    alignItems: "center",
                    borderBottom: "1px solid var(--line-1)",
                    display: "grid",
                    gap: 10,
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    padding: "0 0 8px"
                  }}
                >
                  <span>
                    <strong>{user.name}</strong>
                    <small style={{ color: "var(--fg-1)", display: "block", marginTop: 3 }}>
                      {user.email}
                    </small>
                  </span>
                  <span className="denta-badge">{user.role}</span>
                </article>
              ))}
            </div>
          </article>
        </section>

        <section className="denta-card">
          <span className="product-eyebrow">Agent approval rules</span>
          <h2 style={{ fontSize: 18, margin: "4px 0 14px" }}>Writes pause before anything changes</h2>
          <dl style={{ display: "grid", gap: 10, margin: 0 }}>
            <SettingLine label="Claims" value="Post, appeal, and batch submit require HITL approval" />
            <SettingLine label="Schedule" value="Book, reschedule, and cancel require HITL approval" />
            <SettingLine label="Reports" value="QuickBooks journal entries and deposits require HITL approval" />
            <SettingLine label="Voice" value="Outbound booking pauses at an approval card before creating the appointment" />
          </dl>
        </section>
      </div>
    </ProductPageShell>
  );
}

function SettingLine({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "grid",
        gap: 12,
        gridTemplateColumns: "140px minmax(0, 1fr)"
      }}
    >
      <dt style={{ color: "var(--fg-1)", fontSize: 13 }}>{label}</dt>
      <dd style={{ fontSize: 13, fontWeight: 650, margin: 0 }}>{value}</dd>
    </div>
  );
}
