import React from "react";

import { marcusMarkers, priyaMarkers, saraMarkers } from "./__fixtures__/storyboardMarkers";

type ToolCallProps = {
  name: string;
  status: "planned" | "hitl" | "ready";
};

function ToolCall({ name, status }: ToolCallProps) {
  return (
    <li className="sb-tool-call">
      <span>{name}</span>
      <span>{status}</span>
    </li>
  );
}

function MarkerCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="sb-card" aria-label={title}>
      <p className="sb-kicker">{title}</p>
      {children}
    </section>
  );
}

export function SaraHuddleStoryboard() {
  return (
    <main className="sb-shell sb-huddle" data-screen="HuddleHome">
      <section className="sb-huddle-hero">
        <p className="sb-date">{saraMarkers.date}</p>
        <h1>{saraMarkers.productionLine}</h1>
        <p className="sb-agent-pill">{saraMarkers.agentState}</p>
      </section>

      <section className="sb-recall-row" data-screen="RecallDrawer" aria-label="RecallDrawer">
        {["[recall patient one]", "[recall patient two]", "[recall patient three]"].map((patient) => (
          <MarkerCard key={patient} title={patient}>
            <p>[clinical context]</p>
            <p>[primary insurance] · [treatment-plan value]</p>
            <span className="sb-chip">[likelihood to book]</span>
          </MarkerCard>
        ))}
      </section>

      <aside className="sb-today" data-screen="TodayColumn" aria-label="TodayColumn">
        <p className="sb-kicker">TodayColumn</p>
        <p>[today patient count]</p>
        <p>[chair gap summary]</p>
      </aside>

      <aside className="sb-side-panel" data-screen="CallSidePanel" aria-label="CallSidePanel">
        <p className="sb-kicker">CallSidePanel</p>
        <p>{saraMarkers.agentGreeting}</p>
        <p>{saraMarkers.filteredIntent}</p>
        <p>{saraMarkers.callConfirmation}</p>
        <ul>
          <ToolCall name={saraMarkers.toolSlot} status="ready" />
          <ToolCall name={saraMarkers.toolContext} status="ready" />
          <ToolCall name={saraMarkers.toolBook} status="hitl" />
        </ul>
        <div className="sb-approval" data-screen="HITLApprovalCard">
          <p className="sb-kicker">HITLApprovalCard</p>
          <p>{saraMarkers.hitlQuestion}</p>
          <button type="button">Approve</button>
        </div>
      </aside>
    </main>
  );
}

export function MarcusOpsStoryboard() {
  return (
    <main className="sb-shell sb-ops" data-screen="OpsHome">
      <nav className="sb-nav" aria-label="Ops navigation">
        <span>Locations</span>
        <span>KPIs</span>
        <span>Claims</span>
        <span>Reports</span>
        <span>Agent</span>
      </nav>

      <section className="sb-kpi-wall" data-screen="KPIWall" aria-label="KPIWall">
        <p className="sb-kicker">KPIWall</p>
        <h1>{marcusMarkers.collectionRow}</h1>
        <div className="sb-command" data-screen="CommandPalette">
          <p className="sb-kicker">CommandPalette</p>
          <p>{marcusMarkers.command}</p>
        </div>
        <div className="sb-daysheet" data-screen="DaysheetReview">
          <p className="sb-kicker">DaysheetReview</p>
          <p>{marcusMarkers.reportingPrompt}</p>
        </div>
      </section>

      <aside className="sb-context" data-screen="AnswerPanel" aria-label="AnswerPanel">
        <p className="sb-kicker">AnswerPanel</p>
        <p>{marcusMarkers.answer}</p>
        <ul>
          <ToolCall name={marcusMarkers.toolCompare} status="ready" />
          <ToolCall name={marcusMarkers.toolClaims} status="ready" />
          <ToolCall name={marcusMarkers.toolSearch} status="ready" />
        </ul>
        <div className="sb-approval" data-screen="BatchDraftHITL">
          <p className="sb-kicker">BatchDraftHITL</p>
          <p>{marcusMarkers.batchDraft}</p>
          <ToolCall name={marcusMarkers.toolAppeal} status="hitl" />
        </div>
        <div className="sb-approval" data-screen="QBOPostConfirm">
          <p className="sb-kicker">QBOPostConfirm</p>
          <ToolCall name={marcusMarkers.toolQbo} status="hitl" />
        </div>
        <div className="sb-preview" data-screen="PayrollPreviewGate">
          <p className="sb-kicker">PayrollPreviewGate</p>
          <p>{marcusMarkers.payrollGate}</p>
        </div>
      </aside>
    </main>
  );
}

export function PriyaVoiceStoryboard() {
  return (
    <main className="sb-shell sb-voice" data-screen="RecallWorkbench">
      <section className="sb-kpi-wall" aria-label="RecallWorkbench">
        <p className="sb-kicker">RecallWorkbench</p>
        <h1>{priyaMarkers.queueTitle}</h1>
        <div className="sb-card" data-screen="ScoreInspector">
          <p className="sb-kicker">ScoreInspector</p>
          <p>{priyaMarkers.score}</p>
        </div>
        <div className="sb-card" data-screen="CallQueueDock">
          <p className="sb-kicker">CallQueueDock</p>
          <p>{priyaMarkers.selectedBlock}</p>
          <ToolCall name={priyaMarkers.toolScore} status="ready" />
          <ToolCall name={priyaMarkers.toolCallStart} status="ready" />
        </div>
      </section>

      <aside className="sb-context" data-screen="LiveTranscript" aria-label="LiveTranscript">
        <p className="sb-kicker">LiveTranscript</p>
        <p>{priyaMarkers.transcript}</p>
        <div className="sb-alert" data-screen="TakeoverBanner">
          <p className="sb-kicker">TakeoverBanner</p>
          <p>{priyaMarkers.takeover}</p>
          <ToolCall name={priyaMarkers.toolTakeover} status="ready" />
        </div>
        <div className="sb-card" data-screen="HandbackPrompt">
          <p className="sb-kicker">HandbackPrompt</p>
          <p>{priyaMarkers.handback}</p>
          <ToolCall name={priyaMarkers.toolTranscript} status="ready" />
          <ToolCall name={priyaMarkers.toolSchedule} status="hitl" />
        </div>
        <div className="sb-approval">
          <p className="sb-kicker">VoiceConfirm</p>
          <p>{priyaMarkers.voiceConfirm}</p>
          <button type="button">Approve</button>
        </div>
      </aside>
    </main>
  );
}
