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
  state: "connected" | "review" | "ready" | "offline";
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

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCollapsed((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="denta-product-shell" data-copilot-collapsed={collapsed} data-denta-product-page>
      <header className="denta-topbar">
        <strong>Denta</strong>
        <span>{location}</span>
        <Button
          size="sm"
          intent="secondary"
          aria-label={collapsed ? "Open copilot panel" : "Collapse copilot panel"}
          onClick={() => setCollapsed((current) => !current)}
        >
          Command K
        </Button>
        <span>{userLabel}</span>
      </header>
      <aside className="denta-nav" aria-label="Primary">
        {navItems.map((item) => (
          <a aria-current={currentPath === item.href ? "page" : undefined} href={item.href} key={item.href}>
            {item.label}
          </a>
        ))}
      </aside>
      <main className="denta-main">{children}</main>
      <aside className="denta-copilot" data-copilot id="copilot">
        {collapsed ? <div className="denta-copilot-rail">AI</div> : copilot}
      </aside>
      <footer className="denta-statusbar">
        {statuses.map((status) => (
          <span data-state={status.state} key={status.label}>
            {status.label}: {status.state}
          </span>
        ))}
      </footer>
    </div>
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
