"use client";

import type { ReactNode } from "react";
import { Component, useEffect, useState } from "react";

import { Button } from "./Button";

export type Tone = "neutral" | "positive" | "warning" | "danger";

export type NavItem = {
  href: string;
  label: string;
};

export type ConnectionStatus = {
  label: string;
  state: "connected" | "database" | "local" | "ready" | "offline" | "review" | "sarvam";
};

const NAV_GROUPS = [
  { label: "Core", hrefs: ["/dashboard", "/schedule", "/patients"] },
  { label: "Billing", hrefs: ["/claims", "/reports"] },
  { label: "Outreach", hrefs: ["/recall", "/voice"] },
  { label: "Pipeline", hrefs: ["/inventory", "/payroll"] },
  { label: "System", hrefs: ["/settings"] }
];

const NAV_META: Record<string, { icon: string; preview?: boolean }> = {
  "/claims": { icon: "M6 3h9l3 3v15H6z M14 3v4h4 M9 11h6 M9 15h6" },
  "/dashboard": { icon: "M4 4h7v7H4z M13 4h7v4h-7z M13 10h7v10h-7z M4 13h7v7H4z" },
  "/inventory": { icon: "M4 8l8-4 8 4-8 4z M4 8v8l8 4 8-4V8 M12 12v8", preview: true },
  "/patients": { icon: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20a5 5 0 0 1 10 0 M17 11a2.5 2.5 0 1 0 0-5 M15 20a4 4 0 0 1 6 0" },
  "/payroll": { icon: "M12 3v18 M8 7h6a3 3 0 0 1 0 6h-4a3 3 0 0 0 0 6h6", preview: true },
  "/recall": { icon: "M7 5l3 5-2 2c1.5 3 3.5 5 6.5 6.5l2-2 5 3-2 3c-8 0-15-7-15-15z" },
  "/reports": { icon: "M5 20V9 M12 20V4 M19 20v-7" },
  "/schedule": { icon: "M5 5h14v15H5z M8 3v4 M16 3v4 M5 9h14" },
  "/settings": { icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3 M12 19v3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M2 12h3 M19 12h3 M4.9 19.1L7 17 M17 7l2.1-2.1" },
  "/voice": { icon: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M6 10v1a6 6 0 0 0 12 0v-1 M12 17v4" }
};

export function ProductShell({
  children,
  copilot,
  currentPath,
  location = "North Park Dental",
  navItems,
  statuses,
  userLabel = "Sara Chen"
}: {
  children: ReactNode;
  copilot: ReactNode;
  currentPath: string;
  location?: string;
  navItems: NavItem[];
  statuses: ConnectionStatus[];
  userLabel?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandValue, setCommandValue] = useState("");

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const visibleSections = NAV_GROUPS.map((section) => ({
    ...section,
    items: section.hrefs
      .map((href) => navItems.find((item) => item.href === href))
      .filter((item): item is NavItem => Boolean(item))
  })).filter((section) => section.items.length > 0);

  return (
    <div className="denta-product-shell" data-copilot-collapsed={collapsed} data-denta-product-page>
      <header className="denta-topbar">
        <strong>Denta</strong>
        <span>{location}</span>
        <button className="denta-command-trigger" onClick={() => setCommandOpen(true)} type="button">
          <span>Search or ask...</span>
          <kbd>⌘K</kbd>
        </button>
        <button
          className="denta-copilot-toggle"
          type="button"
          aria-label={collapsed ? "Open copilot panel" : "Collapse copilot panel"}
          onClick={() => setCollapsed((current) => !current)}
        >
          {collapsed ? "Show AI" : "Hide AI"}
        </button>
        <span>{userLabel}</span>
      </header>
      <aside className="denta-nav" aria-label="Primary">
        {visibleSections.map((section) => (
          <section className="denta-nav-section" key={section.label}>
            <span>{section.label}</span>
            {section.items.map((item) => (
              <a aria-current={currentPath === item.href ? "page" : undefined} href={item.href} key={item.href}>
                <NavIcon href={item.href} />
                <span>{item.label}</span>
                {NAV_META[item.href]?.preview ? <small>Preview</small> : null}
              </a>
            ))}
          </section>
        ))}
      </aside>
      <main className="denta-main">{children}</main>
      <aside className="denta-copilot" data-copilot id="copilot">
        {collapsed ? <div className="denta-copilot-rail">AI</div> : copilot}
      </aside>
      <footer className="denta-statusbar">
        {statuses.map((status) => (
          <span data-state={status.state} key={status.label}>
            {status.label}: {statusLabel(status)}
          </span>
        ))}
      </footer>
      {commandOpen ? (
        <div className="denta-command-overlay" role="presentation">
          <section className="denta-command-dialog" aria-label="Command palette" role="dialog">
            <input
              autoFocus
              aria-label="Search or ask"
              onChange={(event) => setCommandValue(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  runCommandPalette(commandValue, navItems);
                  setCommandOpen(false);
                }
              }}
              placeholder="Search pages or ask the agent"
              value={commandValue}
            />
            <div>
              {navItems.map((item) => (
                <button
                  key={item.href}
                  onClick={() => {
                    window.location.href = item.href;
                    setCommandOpen(false);
                  }}
                  type="button"
                >
                  <NavIcon href={item.href} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <div>
              {["production today", "show unpaid claims older than 60 days", "fill next schedule gap"].map(
                (prompt) => (
                  <button
                    key={prompt}
                    onClick={() => {
                      sendCopilotQuestion(prompt);
                      setCollapsed(false);
                      setCommandOpen(false);
                    }}
                    type="button"
                  >
                    <span>{prompt}</span>
                  </button>
                )
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function NavIcon({ href }: { href: string }) {
  const path = NAV_META[href]?.icon ?? "M4 12h16";
  return (
    <svg aria-hidden="true" data-icon-purpose="navigation" fill="none" height="16" viewBox="0 0 24 24" width="16">
      <path d={path} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
    </svg>
  );
}

function statusLabel(status: ConnectionStatus) {
  if (status.state === "connected") {
    return "connected ✓";
  }
  if (status.state === "database") {
    return "local database ✓";
  }
  if (status.state === "sarvam") {
    return "Sarvam live ✓";
  }
  if (status.state === "local" || status.state === "review") {
    return "local mode ✓";
  }
  if (status.state === "ready") {
    return "ready ✓";
  }
  return "offline";
}

function runCommandPalette(value: string, navItems: NavItem[]) {
  const query = value.trim();
  if (!query) {
    return;
  }
  const destination = navItems.find((item) => item.label.toLowerCase().includes(query.toLowerCase()));
  if (destination) {
    window.location.href = destination.href;
    return;
  }
  sendCopilotQuestion(query);
}

function sendCopilotQuestion(message: string) {
  window.dispatchEvent(
    new CustomEvent("denta-copilot-command", {
      detail: {
        message,
        mode: message.includes("fill") && message.includes("gap") ? "scheduling" : "read"
      }
    })
  );
}

export function Card({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <section className="denta-card">
      {title ? <h2>{title}</h2> : null}
      {children}
    </section>
  );
}

export type DataTableColumn<Row> = {
  align?: "left" | "right";
  header: string;
  key: string;
  render: (row: Row) => ReactNode;
  sortable?: boolean;
};

export function DataTable<Row>({
  columns,
  rows,
  rowKey
}: {
  columns: Array<DataTableColumn<Row>>;
  rowKey: (row: Row) => string;
  rows: Row[];
}) {
  return (
    <table className="denta-table">
      <thead>
        <tr>
          {columns.map((column) => (
            <th aria-sort={column.sortable ? "none" : undefined} key={column.key}>
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={rowKey(row)}>
            {columns.map((column) => (
              <td className={column.align === "right" ? "denta-numeric" : undefined} key={column.key}>
                {column.render(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function KPIStat({
  delta,
  label,
  source,
  target,
  value
}: {
  delta: string;
  label: string;
  source: string;
  target: string;
  value: string;
}) {
  return (
    <Card>
      <div className="denta-kpi-stat">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>
          Target {target} / {delta}
        </small>
        <small>{source}</small>
      </div>
    </Card>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span className="denta-badge" data-tone={tone}>
      {children}
    </span>
  );
}

export function ChartFrame({ children, title }: { children: ReactNode; title: string }) {
  return (
    <Card>
      <div className="denta-chart-frame">
        <h2>{title}</h2>
        {children}
      </div>
    </Card>
  );
}

export function Sheet({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section aria-label={title} className="denta-sheet">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function CommandPalette({
  commands,
  label = "Command palette"
}: {
  commands: string[];
  label?: string;
}) {
  return (
    <section aria-label={label} className="denta-command-palette">
      <input aria-label="Command" />
      <div className="denta-command-actions">
        {commands.map((command) => (
          <Button intent="secondary" key={command} size="sm">
            {command}
          </Button>
        ))}
      </div>
    </section>
  );
}

export function CopilotPanel({
  children,
  context,
  title = "Denta AI"
}: {
  children: ReactNode;
  context: string;
  title?: string;
}) {
  return (
    <>
      <header className="denta-copilot-header">
        <strong>{title}</strong>
        <p>{context}</p>
      </header>
      <div className="denta-copilot-body">{children}</div>
      <footer className="denta-copilot-footer">
        <label>
          Ask about your practice
          <textarea />
        </label>
        <Button size="sm">Send</Button>
      </footer>
    </>
  );
}

export function ToolCallCard({
  args,
  duration,
  name,
  status
}: {
  args: string;
  duration: string;
  name: string;
  status: "running" | "complete" | "failed";
}) {
  return (
    <article className="denta-tool-card">
      <strong>{name}</strong>
      <span>{args}</span>
      <Badge tone={status === "failed" ? "danger" : status === "running" ? "warning" : "positive"}>
        {status} / {duration}
      </Badge>
    </article>
  );
}

export function HITLCard({
  action,
  after,
  before,
  onApprove,
  onDeny
}: {
  action: string;
  after: string;
  before: string;
  onApprove?: () => void;
  onDeny?: () => void;
}) {
  return (
    <article className="denta-hitl-card">
      <strong>{action}</strong>
      <span>Before: {before}</span>
      <span>After: {after}</span>
      <div className="denta-hitl-actions">
        <Button onClick={onApprove} size="sm">
          Approve
        </Button>
        <Button intent="secondary" size="sm">
          Edit
        </Button>
        <Button intent="secondary" onClick={onDeny} size="sm">
          Deny
        </Button>
      </div>
    </article>
  );
}

export function CitationChip({
  children,
  href
}: {
  children: ReactNode;
  href: string;
}) {
  return (
    <a className="denta-citation-chip" href={href}>
      {children}
    </a>
  );
}

export function EmptyState({
  action,
  detail,
  title
}: {
  action?: ReactNode;
  detail: string;
  title: string;
}) {
  return (
    <section className="denta-empty">
      <strong>{title}</strong>
      <span>{detail}</span>
      {action}
    </section>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-label="Loading" role="status">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="denta-skeleton" key={index} style={{ marginTop: index === 0 ? 0 : 8 }} />
      ))}
    </div>
  );
}

type ErrorBoundaryState = {
  error: Error | null;
};

export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: (error: Error) => ReactNode },
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override render() {
    if (this.state.error) {
      return this.props.fallback ? (
        this.props.fallback(this.state.error)
      ) : (
        <EmptyState
          title="This section could not load"
          detail={this.state.error.message}
          action={<Button onClick={() => this.setState({ error: null })}>Retry</Button>}
        />
      );
    }
    return this.props.children;
  }
}
