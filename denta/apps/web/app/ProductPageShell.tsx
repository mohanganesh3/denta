import {
  Button,
  CopilotPanel,
  EmptyState,
  LoadingSkeleton,
  ProductShell,
  ToolCallCard
} from "@denta/ui";
import type { ConnectionStatus, NavItem } from "@denta/ui";
import type { ReactNode } from "react";

const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/schedule", label: "Schedule" },
  { href: "/patients", label: "Patients" },
  { href: "/claims", label: "Claims" },
  { href: "/recall", label: "Recall" },
  { href: "/reports", label: "Reports" },
  { href: "/inventory", label: "Inventory" },
  { href: "/payroll", label: "Payroll" },
  { href: "/voice", label: "Voice" },
  { href: "/settings", label: "Settings" }
];

const statuses: ConnectionStatus[] = [
  { label: "Open Dental", state: "review" },
  { label: "QuickBooks", state: "review" },
  { label: "Sarvam", state: "review" },
  { label: "Agent", state: "ready" }
];

const pageSuggestions: Record<string, string> = {
  "/claims": "I can see this claims queue context. Select claims to draft a HITL posting proposal.",
  "/dashboard": "Once KPI rows load, I can explain the production gap and suggest recall fills.",
  "/inventory": "I don't have live inventory counts yet - that wiring is in our pipeline. I can show QBO vendor spend patterns.",
  "/payroll": "I don't have payroll posting approval yet - here's what I CAN do: build a dental-aware preview and export approved totals to accounting.",
  "/recall": "Select due recall patients and I can score an outbound call block.",
  "/reports": "I can prepare the daysheet and hold accounting posts for approval.",
  "/schedule": "Click a gap and I can score recall patients for that slot.",
  "/voice": "Voice mode can run simulated outbound calls and preserve transcript state."
};

export function ProductPageShell({
  children,
  currentPath,
  description,
  title
}: {
  children?: ReactNode;
  currentPath: string;
  description: string;
  title: string;
}) {
  return (
    <ProductShell
      currentPath={currentPath}
      navItems={navItems}
      statuses={statuses}
      copilot={
        <CopilotPanel context={title}>
          <EmptyState
            title="Page-aware copilot"
            detail={pageSuggestions[currentPath] ?? "Ask a practice-data question from this surface."}
          />
          <ToolCallCard
            args={`page: ${currentPath}`}
            duration="idle"
            name="supervisor_plan"
            status="complete"
          />
        </CopilotPanel>
      }
    >
      <div style={{ display: "grid", gap: 16 }}>
        <nav aria-label="Breadcrumb" style={{ color: "var(--fg-1)", fontSize: 12 }}>
          Practice / {title}
        </nav>
        <header>
          <p style={{ color: "var(--fg-1)", fontSize: 12, letterSpacing: "0.04em", textTransform: "uppercase" }}>
            Source-bound surface
          </p>
          <h1
            style={{
              fontFamily: "var(--font-body)",
              fontSize: 32,
              fontWeight: 720,
              lineHeight: "36px",
              margin: 0
            }}
          >
            {title}
          </h1>
          <p style={{ color: "var(--fg-1)", maxWidth: 680 }}>{description}</p>
        </header>
        {children ?? (
          <EmptyState
            title={`${title} shell is ready`}
            detail="This page will render only source-backed data as its goal implementation lands."
            action={
              <Button href="#copilot" intent="secondary">
                Open Copilot
              </Button>
            }
          />
        )}
        <LoadingSkeleton rows={3} />
      </div>
    </ProductShell>
  );
}
