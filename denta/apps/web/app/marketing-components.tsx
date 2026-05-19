import { integrationMarks, siteLinks } from "./marketing-content";
import type { ReactNode } from "react";

export function MarketingNav() {
  return (
    <header className="marketing-nav">
      <a className="brand-link" href="/">
        Denta
      </a>
      <nav aria-label="Main navigation">
        {siteLinks.slice(1).map((link) => (
          <a key={link.href} href={link.href}>
            {link.label}
          </a>
        ))}
      </nav>
      <a className="nav-login" href="/login">
        Sign in
      </a>
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="marketing-footer">
      <span>Denta</span>
      <a href="/about">About</a>
      <a href="/team">Team</a>
      <a href="/careers">Careers</a>
      <a href="/legal/privacy">Privacy</a>
      <a href="/legal/terms">Terms</a>
      <a href="/legal/security">Security</a>
      <a href="/style">Style</a>
    </footer>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <>
      <MarketingNav />
      {children}
      <MarketingFooter />
    </>
  );
}

export function IntegrationMark({ name }: { name: string }) {
  const brandClass = name.toLowerCase().replaceAll(" ", "-");

  return (
    <span className={`integration-mark integration-mark-${brandClass}`} aria-label={`${name} integration`}>
      <span aria-hidden="true" />
      <strong>{name}</strong>
    </span>
  );
}

export function IntegrationStrip() {
  return (
    <section className="integration-strip" aria-label="Integrations">
      {integrationMarks.map((name) => (
        <IntegrationMark key={name} name={name} />
      ))}
    </section>
  );
}
