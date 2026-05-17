import { notFound } from "next/navigation";

import { IntegrationStrip, PageShell } from "../../marketing-components";
import { ProductSlug, products } from "../../marketing-content";

const slugs = Object.keys(products) as ProductSlug[];

export function generateStaticParams() {
  return slugs.map((slug) => ({ slug }));
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!slugs.includes(slug as ProductSlug)) {
    notFound();
  }
  const product = products[slug as ProductSlug];
  return (
    <PageShell>
      <main className="page-shell">
        <section className="page-hero">
          <p className="eyebrow">{product.eyebrow}</p>
          <h1 className="page-title">{product.title}</h1>
          <p className="page-deck">{product.deck}</p>
        </section>
        <section className="stat-grid" aria-label={`${product.eyebrow} metrics`}>
          {product.stats.map((stat) => (
            <div className="stat-tile" key={stat.label}>
              <span>{stat.label}</span>
              <strong className="tabular-nums">{stat.value}</strong>
            </div>
          ))}
        </section>
        <section className="split-section">
          <div>
            <p className="eyebrow">How it works</p>
            <h2>Built around real practice operations.</h2>
          </div>
          <ul className="proof-list">
            {product.proof.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <IntegrationStrip />
      </main>
    </PageShell>
  );
}
