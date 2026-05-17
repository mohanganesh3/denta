import { notFound } from "next/navigation";

import { PageShell } from "../../marketing-components";
import { blogPosts } from "../../marketing-content";

export function generateStaticParams() {
  return blogPosts.map((post) => ({ slug: post.slug }));
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = blogPosts.find((candidate) => candidate.slug === slug);
  if (!post) {
    notFound();
  }
  return (
    <PageShell>
      <main className="page-shell article-page">
        <article>
          <p className="eyebrow">Denta notes</p>
          <h1 className="page-title">{post.title}</h1>
          <time dateTime={post.date}>{post.date}</time>
          <p className="page-deck">{post.excerpt}</p>
          <div className="prose-block">
            {post.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </article>
      </main>
    </PageShell>
  );
}
