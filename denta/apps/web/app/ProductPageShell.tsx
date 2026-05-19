"use client";

import { Button, EmptyState, ProductShell } from "@denta/ui";
import type { ConnectionStatus, NavItem } from "@denta/ui";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { PracticeCopilot } from "./PracticeCopilot";

export const productNavItems: NavItem[] = [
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

export const productStatuses: ConnectionStatus[] = [
  { label: "Practice data", state: "database" },
  { label: "QuickBooks sandbox", state: "local" },
  { label: "Agent", state: "sarvam" }
];

const defaultStatuses = productStatuses;

export function useIntegrationStatuses(): ConnectionStatus[] {
  const [statuses, setStatuses] = useState<ConnectionStatus[]>(defaultStatuses);
  useEffect(() => {
    fetch("/api/health/integrations")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const next: ConnectionStatus[] = [];
        if (data.clinical) {
          const patients = data.clinical.patients ?? 0;
          next.push({
            label: `Clinical (${patients.toLocaleString()} patients)`,
            state: data.clinical.status === "connected" ? "connected" : "offline",
          });
        }
        if (data.accounting) {
          next.push({
            label: data.accounting.label ?? "Accounting",
            state: data.accounting.status === "connected" ? "connected" : "offline",
          });
        }
        if (data.payroll) {
          next.push({
            label: data.payroll.label ?? "Payroll",
            state: data.payroll.status === "preview" ? "local" : "connected",
          });
        }
        if (data.agent) {
          next.push({
            label: "Agent",
            state: data.agent.mode === "live" ? "sarvam" : "local",
          });
        }
        setStatuses(next);
      })
      .catch(() => {});
  }, []);
  return statuses;
}

const pageSuggestions: Record<string, string> = {
  "/claims": "I can see this claims queue context. Select claims to draft a HITL posting proposal.",
  "/dashboard": "Once KPI rows load, I can explain the production gap and suggest recall fills.",
  "/inventory": "Live inventory counts are not connected yet. I can show the reorder workflow and QuickBooks vendor evidence when credentials are present.",
  "/payroll": "Payroll posting needs production approval. I can build a dental-aware preview and export approved totals to accounting.",
  "/recall": "Select due recall patients and I can score an outbound call block.",
  "/reports": "I can prepare the daysheet and hold accounting posts for approval.",
  "/schedule": "Click a gap and I can score recall patients for that slot.",
  "/voice": "Voice mode runs supervised Sarvam speech turns and preserves transcript state."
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
  const statuses = useIntegrationStatuses();
  return (
    <ProductShell
      currentPath={currentPath}
      navItems={productNavItems}
      statuses={statuses}
      copilot={
        <PracticeCopilot
          context={pageSuggestions[currentPath] ?? "Ask a practice-data question from this surface."}
          currentPath={currentPath}
        />
      }
    >
      <div style={{ display: "grid", gap: 16 }}>
        <nav aria-label="Breadcrumb" style={{ color: "var(--fg-1)", fontSize: 12 }}>
          Practice / {title}
        </nav>
        <header>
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
      </div>
    </ProductShell>
  );
}
