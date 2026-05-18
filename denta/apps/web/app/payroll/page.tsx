"use client";

import { useEffect, useState } from "react";

type PayrollPreview = {
  configured: boolean;
  honest_dialog: string;
  employees: Array<{ email: string | null; name: string; uuid: string }>;
  pay_schedules: Array<Record<string, unknown>>;
};

type LoadState =
  | { kind: "loading" }
  | { detail: string; kind: "error" }
  | { data: PayrollPreview; kind: "ready" };

export default function PayrollPreviewPage() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    fetch("/api/payroll/preview", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { detail?: string };
          throw new Error(body.detail ?? `Payroll preview returned ${response.status}`);
        }
        return response.json() as Promise<PayrollPreview>;
      })
      .then((data) => {
        if (active) {
          setState({ data, kind: "ready" });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            detail: error instanceof Error ? error.message : "Payroll preview did not load.",
            kind: "error"
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (state.kind === "loading") {
    return <PayrollShell dialog="Reading the payroll preview API." status="Loading" />;
  }

  if (state.kind === "error") {
    return <PayrollShell dialog={state.detail} status="Needs API connection" />;
  }

  return (
    <PayrollShell
      dialog={state.data.honest_dialog}
      employeeCount={state.data.employees.length}
      scheduleCount={state.data.pay_schedules.length}
      status={state.data.configured ? "Gusto demo connected" : "Waiting for credentials"}
    />
  );
}

function PayrollShell({
  dialog,
  employeeCount = 0,
  scheduleCount = 0,
  status
}: {
  dialog: string;
  employeeCount?: number;
  scheduleCount?: number;
  status: string;
}) {
  return (
    <main className="payroll-shell">
      <section className="payroll-main" data-screen="PayrollPreview">
        <p className="product-eyebrow">Payroll Preview</p>
        <h1 className="payroll-title">Payroll stays gated until Gusto is connected.</h1>
        <p className="payroll-dialog">{dialog}</p>
        <div className="payroll-rail" aria-label="Payroll preview state">
          <div>
            <span>Gusto demo reads</span>
            <strong>{status}</strong>
          </div>
          <div>
            <span>Employees</span>
            <strong className="tabular-nums">{employeeCount}</strong>
          </div>
          <div>
            <span>Pay schedules</span>
            <strong className="tabular-nums">{scheduleCount}</strong>
          </div>
          <div>
            <span>Dental logic</span>
            <strong>Open Dental hours to QBO JournalEntry</strong>
          </div>
          <div>
            <span>Posting</span>
            <strong>Blocked behind approval</strong>
          </div>
        </div>
      </section>
    </main>
  );
}
