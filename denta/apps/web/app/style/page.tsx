import { PageShell } from "../marketing-components";

const colors = [
  ["Background", "#FAFAF7"],
  ["Ink", "#0E0E11"],
  ["Accent", "#0F6B5C"],
  ["Positive", "#1A7F4C"],
  ["Warning", "#B66B00"],
  ["Danger", "#A8302A"]
] as const;

export default function StylePage() {
  return (
    <PageShell>
      <main className="page-shell">
        <section className="page-hero">
          <p className="eyebrow">Style</p>
          <h1 className="page-title">A restrained system for dense operating software.</h1>
          <p className="page-deck">
            Warm near-white, black ink, one dental teal accent, tabular numbers, and short motion.
          </p>
        </section>
        <section className="style-grid" aria-label="Color tokens">
          {colors.map(([label, value]) => (
            <div className="style-chip" key={label}>
              <span className="swatch" style={{ backgroundColor: value }} />
              <span>{label}</span>
              <code>{value}</code>
            </div>
          ))}
        </section>
        <section className="split-section">
          <div>
            <p className="eyebrow">Type</p>
            <h2>Display text stays for true page-level moments.</h2>
          </div>
          <div className="type-ramp">
            <p className="page-title">Practice operating view</p>
            <p className="page-deck">Numbers use tabular settings and compact row rhythm.</p>
            <p className="tabular-nums">98.4% collection rate</p>
          </div>
        </section>
      </main>
    </PageShell>
  );
}
