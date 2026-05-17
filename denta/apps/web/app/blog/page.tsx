import { PageShell } from "../marketing-components";
import { blogPosts } from "../marketing-content";

export default function BlogIndexPage() {
  return (
    <PageShell>
      <main className="page-shell">
        <section className="page-hero">
          <p className="eyebrow">Blog</p>
          <h1 className="page-title">Notes on dental operations, claims, and practice data.</h1>
          <p className="page-deck">
            Short essays for owners who want fewer reports and better operating habits.
          </p>
        </section>
        <section className="article-list" aria-label="Articles">
          {blogPosts.map((post) => (
            <article className="article-row" key={post.slug}>
              <time dateTime={post.date}>{post.date}</time>
              <a href={`/blog/${post.slug}`}>{post.title}</a>
              <p>{post.excerpt}</p>
            </article>
          ))}
        </section>
      </main>
    </PageShell>
  );
}
