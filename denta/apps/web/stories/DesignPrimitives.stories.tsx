import React from "react";
import type { Meta, StoryObj } from "@storybook/react";
import {
  Badge,
  Button,
  Card,
  ChartFrame,
  CitationChip,
  CommandPalette,
  CopilotPanel,
  DataTable,
  EmptyState,
  HITLCard,
  KPIStat,
  LoadingSkeleton,
  ProductShell,
  ToolCallCard
} from "@denta/ui";

type ClaimRow = {
  amount: string;
  claim: string;
  patient: string;
  status: string;
};

const meta = {
  title: "Denta UX Rebuild/Primitives",
  parameters: {
    docs: {
      description: {
        component:
          "Goal 2 primitives for the rebuilt Denta shell. Values are bracketed source markers until product pages bind real APIs."
      }
    }
  }
} satisfies Meta;

export default meta;

export const Shell: StoryObj = {
  render: () => (
    <ProductShell
      currentPath="/dashboard"
      navItems={[
        { href: "/dashboard", label: "Dashboard" },
        { href: "/schedule", label: "Schedule" },
        { href: "/claims", label: "Claims" },
        { href: "/reports", label: "Reports" }
      ]}
      statuses={[
        { label: "Open Dental", state: "connected" },
        { label: "QuickBooks", state: "review" },
        { label: "Sarvam", state: "ready" }
      ]}
      copilot={
        <CopilotPanel context="Dashboard">
          <ToolCallCard
            args="metric: production_gap"
            duration="[duration]"
            name="metric_compute"
            status="complete"
          />
          <HITLCard
            action="Book recall slot"
            before="[open slot]"
            after="[proposed appointment]"
          />
        </CopilotPanel>
      }
    >
      <KPIStat
        label="Production"
        value="[production]"
        target="[target]"
        delta="[delta]"
        source="Open Dental procedurelogs"
      />
    </ProductShell>
  )
};

export const DataPrimitives: StoryObj = {
  render: () => {
    const rows: ClaimRow[] = [
      { amount: "[amount]", claim: "[claim id]", patient: "[patient]", status: "Draft" },
      { amount: "[amount]", claim: "[claim id]", patient: "[patient]", status: "Denied" }
    ];
    return (
      <div style={{ display: "grid", gap: 16, maxWidth: 960 }}>
        <Card title="KPI">
          <KPIStat
            label="Collections"
            value="[rate]"
            target="[target]"
            delta="[delta]"
            source="Open Dental payments and claimprocs"
          />
        </Card>
        <DataTable
          columns={[
            { header: "Claim", key: "claim", render: (row) => row.claim, sortable: true },
            { header: "Patient", key: "patient", render: (row) => row.patient, sortable: true },
            { align: "right", header: "Amount", key: "amount", render: (row) => row.amount },
            { header: "Status", key: "status", render: (row) => <Badge>{row.status}</Badge> }
          ]}
          rowKey={(row) => `${row.claim}-${row.status}`}
          rows={rows}
        />
        <ChartFrame title="Production trend">
          <LoadingSkeleton rows={3} />
        </ChartFrame>
        <EmptyState
          title="No claims match the selected filters"
          detail="Clear the carrier or age filter to return to the full claim queue."
          action={<Button intent="secondary">Clear filters</Button>}
        />
        <CitationChip href="#claim-row">claims table / source query</CitationChip>
        <CommandPalette commands={["/schedule fill-gaps", "/claims post-ready"]} />
      </div>
    );
  }
};
