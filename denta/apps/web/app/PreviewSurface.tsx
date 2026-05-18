"use client";

import { useEffect, useState } from "react";

type PreviewFeature = "inventory" | "inbound_voice" | "payroll";

type SourceStatus = {
  detail: string;
  label: string;
  source_system: string;
  state: "connected" | "needs_credentials" | "not_wired";
};

type PreviewData = {
  configured: boolean;
  feature: PreviewFeature;
  honest_dialog: string;
  source_refs: string[];
  source_status: SourceStatus[];
  surface: string;
  tool_trace: string[];
  workflow_action_label: string;
  workflow_steps: string[];
};

type LoadState =
  | { kind: "loading" }
  | { detail: string; kind: "error" }
  | { data: PreviewData; kind: "ready" };

export function PreviewSurface({
  feature,
  kicker,
  screen,
  title
}: {
  feature: PreviewFeature;
  kicker: string;
  screen: string;
  title: string;
}) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    fetch(`/api/preview/${feature}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { detail?: string };
          throw new Error(body.detail ?? `PreviewAgent returned ${response.status}`);
        }
        return response.json() as Promise<PreviewData>;
      })
      .then((data) => {
        if (active) {
          setState({ data, kind: "ready" });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            detail: error instanceof Error ? error.message : "PreviewAgent did not load.",
            kind: "error"
          });
        }
      });
    return () => {
      active = false;
    };
  }, [feature]);

  if (state.kind === "loading") {
    return (
      <PreviewShell
        dialog="Reading PreviewAgent source state."
        kicker={kicker}
        screen={screen}
        title={title}
      />
    );
  }

  if (state.kind === "error") {
    return (
      <PreviewShell
        dialog={previewFallbackDialog(feature, state.detail)}
        kicker={kicker}
        screen={screen}
        title={title}
      />
    );
  }

  return (
    <PreviewShell
      actionLabel={state.data.workflow_action_label}
      configured={state.data.configured}
      dialog={state.data.honest_dialog}
      kicker={kicker}
      refs={state.data.source_refs}
      screen={screen}
      sourceStatus={state.data.source_status}
      title={title}
      toolTrace={state.data.tool_trace}
      workflowSteps={state.data.workflow_steps}
    />
  );
}

function previewFallbackDialog(feature: PreviewFeature, detail: string) {
  if (/bearer|unauthorized|credentials/i.test(detail)) {
    if (feature === "inventory") {
      return "Inventory is in our pipeline. I can show the planned workflow, but I am not reading live operatory counts yet.";
    }
    if (feature === "payroll") {
      return "Payroll write-back needs Gusto production approval. I can generate a dental-aware preview, but I will not post payroll.";
    }
    return "Inbound voice is in our pipeline. I can show the simulated workflow, but production telephony is not connected yet.";
  }
  return detail;
}

function PreviewShell({
  actionLabel = "Review workflow",
  configured = false,
  dialog,
  kicker,
  refs = [],
  screen,
  sourceStatus = [],
  title,
  toolTrace = [],
  workflowSteps = []
}: {
  actionLabel?: string;
  configured?: boolean;
  dialog: string;
  kicker: string;
  refs?: string[];
  screen: string;
  sourceStatus?: SourceStatus[];
  title: string;
  toolTrace?: string[];
  workflowSteps?: string[];
}) {
  return (
    <main className="preview-shell">
      <section className="preview-main" data-screen={screen}>
        <div className="preview-copy">
          <p className="product-eyebrow">{kicker}</p>
          <h1 className="preview-title">{title}</h1>
          <p className="preview-dialog">{dialog}</p>
          <div className="preview-actions" aria-label="Preview action state">
            <button type="button">{actionLabel}</button>
            <span>{configured ? "Source connected" : "Source not wired up yet"}</span>
          </div>
        </div>

        <aside className="preview-panel" aria-label={`${kicker} source state`}>
          <p>Source State</p>
          <div className="preview-status-list">
            {sourceStatus.length === 0 ? (
              <article>
                <span>PreviewAgent</span>
                <strong>Reading source state</strong>
                <small>Waiting for the typed tool result.</small>
              </article>
            ) : (
              sourceStatus.map((item) => (
                <article key={`${item.source_system}-${item.label}`}>
                  <span>{item.label}</span>
                  <strong>{stateLabel(item.state)}</strong>
                  <small>{item.detail}</small>
                </article>
              ))
            )}
          </div>
        </aside>

        <section className="preview-workflow" aria-label={`${kicker} workflow`}>
          <div>
            <span>Typed tools</span>
            <strong>{toolTrace.length ? toolTrace.join(" -> ") : "preview_explain"}</strong>
          </div>
          <div>
            <span>Source refs</span>
            <strong>{refs.length ? refs.join(" · ") : "waiting"}</strong>
          </div>
          <ol>
            {workflowSteps.length === 0 ? (
              <li>PreviewAgent is loading the workflow.</li>
            ) : (
              workflowSteps.map((step) => <li key={step}>{step}</li>)
            )}
          </ol>
        </section>
      </section>
    </main>
  );
}

function stateLabel(state: SourceStatus["state"]) {
  if (state === "connected") {
    return "Connected";
  }
  if (state === "needs_credentials") {
    return "Needs credentials";
  }
  return "Not wired up yet";
}
