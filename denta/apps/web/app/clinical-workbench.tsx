"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Button, EmptyState, LoadingSkeleton, ProductShell } from "@denta/ui";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import {
  PracticeCopilot,
  sendCopilotCommand,
  type PracticeCitation
} from "./PracticeCopilot";
import { productNavItems, useIntegrationStatuses } from "./ProductPageShell";
import styles from "./clinical-workbench.module.css";

type Provider = {
  id: string;
  name: string;
  type: string;
};

type Operatory = {
  id: string;
  name: string;
};

type ScheduleAppointment = {
  id: string;
  patient_id: string;
  patient_name: string;
  provider_id: string;
  provider_name: string;
  provider_type: string;
  operatory_id: string;
  operatory: string;
  starts_at: string;
  ends_at: string;
  status: string;
  cdt_codes: string[];
  production_cents: number;
  source_query: string;
};

type ScheduleGap = {
  id: string;
  operatory_id: string;
  operatory: string;
  starts_at: string;
  ends_at: string;
  duration_min: number;
  kind: string;
  estimated_production_cents: number;
  source_query: string;
};

type ScheduleResponse = {
  date: string;
  operatories: Operatory[];
  providers: Provider[];
  appointments: ScheduleAppointment[];
  gaps: ScheduleGap[];
  source_query: string;
};

type PatientRow = {
  id: string;
  patient_name: string;
  age: number | null;
  status: string;
  last_visit: string | null;
  next_appointment: string | null;
  next_recall: string | null;
  provider: string | null;
  insurance: string | null;
  recall_status: string;
  balance_cents: number;
  completed_visit_count: number;
  open_claim_count: number;
  unscheduled_treatment_cents: number;
  source_query: string;
};

type PatientResponse = {
  limit: number;
  offset: number;
  patients: PatientRow[];
  total: number;
  source_query: string;
};

type ClaimLineItem = {
  billed_cents: number;
  cdt_code: string;
  paid_cents: number;
  procedure_id: string;
  surface: string | null;
  tooth: string | null;
};

type ClaimRow = {
  id: string;
  claim_number: string;
  patient_name: string;
  provider: string | null;
  carrier: string | null;
  amount_cents: number;
  paid_cents: number;
  status: string;
  age_days: number | null;
  line_count: number;
  line_items?: ClaimLineItem[];
  source_query: string;
};

type ClaimResponse = {
  claims: ClaimRow[];
  source_query: string;
};

type SortDirection = "asc" | "desc";

const queryClient = new QueryClient();

export function ScheduleWorkbench() {
  return (
    <QueryClientProvider client={queryClient}>
      <ScheduleSurface />
    </QueryClientProvider>
  );
}

export function PatientsWorkbench() {
  return (
    <QueryClientProvider client={queryClient}>
      <PatientsSurface />
    </QueryClientProvider>
  );
}

export function ClaimsWorkbench() {
  return (
    <QueryClientProvider client={queryClient}>
      <ClaimsSurface />
    </QueryClientProvider>
  );
}

function ScheduleSurface() {
  const searchParams = useSearchParams();
  const [providerFilter, setProviderFilter] = useState("all");
  const [selected, setSelected] = useState<ScheduleAppointment | ScheduleGap | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(searchParams.get("date"));
  const [currentTimeLabel, setCurrentTimeLabel] = useState("");
  const schedule = useQuery({
    queryKey: ["workbench-schedule", selectedDate],
    queryFn: () =>
      fetchJson<ScheduleResponse>(
        `/api/workbench/schedule${selectedDate ? `?date=${selectedDate}` : ""}`
      ),
    retry: false
  });
  const visibleAppointments = useMemo(
    () =>
      (schedule.data?.appointments ?? []).filter(
        (appointment) => providerFilter === "all" || appointment.provider_id === providerFilter
      ),
    [providerFilter, schedule.data?.appointments]
  );
  const visibleOperatories = schedule.data?.operatories.slice(0, 3) ?? [];
  const visibleGaps = (schedule.data?.gaps ?? []).filter((gap) =>
    visibleOperatories.some((operatory) => operatory.id === gap.operatory_id)
  );

  useEffect(() => {
    function updateCurrentTime() {
      setCurrentTimeLabel(
        new Intl.DateTimeFormat("en-US", {
          hour: "numeric",
          minute: "2-digit"
        }).format(new Date())
      );
    }
    updateCurrentTime();
    const timer = window.setInterval(updateCurrentTime, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <WorkbenchFrame
      context="I can see today’s open chair time and who is most likely to fill it."
      currentPath="/schedule"
      selectedResourceId={selected && "patient_name" in selected ? selected.id : null}
      selectedResourceLabel={selected && "patient_name" in selected ? selected.patient_name : null}
      title="Schedule"
    >
      <Header
        title="Schedule"
        subtitle="Today’s operatories, confirmed visits, and fillable chair time."
        action={<Button href="#copilot" size="sm">Ask about gaps</Button>}
      />
      {renderQueryState(schedule, "Schedule rows could not load", "Check the workbench API and retry.")}
      {schedule.data ? (
        <>
          <section className={styles.toolbar}>
            <Button
              intent="secondary"
              onClick={() => shiftScheduleDate(schedule.data?.date, -1, setSelectedDate, setSelected)}
              size="sm"
            >
              Prev
            </Button>
            <strong className={styles.num}>{formatLongDate(schedule.data.date)}</strong>
            <Button
              intent="secondary"
              onClick={() => shiftScheduleDate(schedule.data?.date, 1, setSelectedDate, setSelected)}
              size="sm"
            >
              Next
            </Button>
            <span className={styles.meta}>View</span>
            <button className={styles.chip} aria-pressed="true" type="button">Day</button>
            <Button
              intent="secondary"
              onClick={() =>
                sendCopilotCommand({
                  message: "create a new appointment in the next available slot",
                  mode: "scheduling"
                })
              }
              size="sm"
            >
              New appointment
            </Button>
          </section>
          <section className={styles.providerFilters} aria-label="Provider filters">
            <button
              className={styles.chip}
              aria-pressed={providerFilter === "all"}
              onClick={() => setProviderFilter("all")}
              type="button"
            >
              All providers
            </button>
            {schedule.data.providers.slice(0, 6).map((provider) => (
              <button
                className={styles.chip}
                aria-pressed={providerFilter === provider.id}
                key={provider.id}
                onClick={() => setProviderFilter(provider.id)}
                type="button"
              >
                {provider.name}
              </button>
            ))}
          </section>
          <section className={styles.scheduleGrid} style={{ "--op-count": visibleOperatories.length } as CSSProperties}>
            <div className={styles.scheduleRow}>
              <div className={styles.scheduleHead}>Time</div>
              {visibleOperatories.map((operatory) => (
                <div className={styles.scheduleHead} key={operatory.id}>{operatory.name}</div>
              ))}
            </div>
            <div className={styles.scheduleRow} aria-label="Current time marker">
              <div className={styles.currentTimeLabel}>{currentTimeLabel || "Current time"}</div>
              {visibleOperatories.map((operatory) => (
                <div className={styles.currentTimeMarker} key={operatory.id}>
                  Current time
                </div>
              ))}
            </div>
            {timeRows().map((timeLabel) => (
              <div className={styles.scheduleRow} key={timeLabel}>
                <div className={styles.timeCell}>{timeLabel}</div>
                {visibleOperatories.map((operatory) => (
                  <div className={styles.slotCell} key={operatory.id}>
                    <ScheduleCell
                      appointments={visibleAppointments}
                      gaps={visibleGaps}
                      onSelect={setSelected}
                      operatoryId={operatory.id}
                      timeLabel={timeLabel}
                    />
                  </div>
                ))}
              </div>
            ))}
          </section>
          {selected ? <ScheduleSheet item={selected} /> : null}
        </>
      ) : null}
    </WorkbenchFrame>
  );
}

function PatientsSurface() {
  const pageSize = 40;
  const [filter, setFilter] = useState<"active" | "all" | "recall_due">("active");
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<keyof PatientRow>("patient_name");
  const [direction, setDirection] = useState<SortDirection>("asc");
  const [selected, setSelected] = useState<PatientRow | null>(null);
  const patients = useQuery({
    queryKey: ["workbench-patients", search, filter, offset],
    queryFn: () =>
      fetchJson<PatientResponse>(
        `/api/workbench/patients?search=${encodeURIComponent(search)}&filter=${filter}&limit=${pageSize}&offset=${offset}`
      ),
    retry: false
  });
  const rows = useMemo(
    () => sortRows(patients.data?.patients ?? [], sortKey, direction),
    [direction, patients.data?.patients, sortKey]
  );

  return (
    <WorkbenchFrame
      context="Patient lookup is ready. Ask for history, recall status, or balances when a row is selected."
      currentPath="/patients"
      title="Patients"
    >
      <Header title="Patients" subtitle="Fast lookup for visit history, recall, insurance, balances, and treatment value." />
      <section className={styles.filters}>
        <label className={styles.searchLabel}>
          <span>Search name, phone, or email</span>
          <input
            aria-label="Search name, phone, or email"
            className={styles.search}
            onChange={(event) => {
              setOffset(0);
              setSearch(event.target.value);
            }}
            type="search"
            value={search}
          />
        </label>
        {[
          ["active", "Active"],
          ["recall_due", "Recall due"],
          ["all", "All"]
        ].map(([value, label]) => (
          <button
            className={styles.chip}
            aria-pressed={filter === value}
            key={value}
            onClick={() => {
              setFilter(value as "active" | "all" | "recall_due");
              setOffset(0);
            }}
            type="button"
          >
            {label}
          </button>
        ))}
      </section>
      {renderQueryState(patients, "Patient rows could not load", "Check the patient workbench API and retry.")}
      {patients.data ? (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <SortableHeader label="Patient" active={sortKey === "patient_name"} onClick={() => toggleSort("patient_name", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Age" active={sortKey === "age"} onClick={() => toggleSort("age", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Last visit" active={sortKey === "last_visit"} onClick={() => toggleSort("last_visit", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Next appt" active={sortKey === "next_appointment"} onClick={() => toggleSort("next_appointment", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Provider" active={sortKey === "provider"} onClick={() => toggleSort("provider", sortKey, direction, setSortKey, setDirection)} />
                  <th>Insurance</th>
                  <SortableHeader label="Balance" active={sortKey === "balance_cents"} onClick={() => toggleSort("balance_cents", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Recall" active={sortKey === "recall_status"} onClick={() => toggleSort("recall_status", sortKey, direction, setSortKey, setDirection)} />
                </tr>
              </thead>
              <tbody>
                {rows.map((patient) => (
                  <tr key={patient.id}>
                    <td><button className={styles.rowButton} onClick={() => setSelected(patient)} type="button">{patient.patient_name}</button></td>
                    <td className={styles.num}>{patient.age ?? "—"}</td>
                    <td className={styles.num}>{shortDate(patient.last_visit)}</td>
                    <td className={styles.num}>{shortDate(patient.next_appointment)}</td>
                    <td>{patient.provider ?? "Unassigned"}</td>
                    <td>{patient.insurance ?? "Self-pay"}</td>
                    <td className={styles.num}>{formatMoney(patient.balance_cents)}</td>
                    <td><StatusPill status={patient.recall_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <section className={styles.pagination} aria-label="Patient pagination">
            <span>
              Showing {patients.data.patients.length === 0 ? 0 : patients.data.offset + 1}-
              {Math.min(patients.data.offset + patients.data.patients.length, patients.data.total)} of {patients.data.total}
            </span>
            <div className={styles.actions}>
              <Button
                disabled={patients.data.offset === 0}
                intent="secondary"
                onClick={() => setOffset(Math.max(0, offset - pageSize))}
                size="sm"
              >
                Previous
              </Button>
              <Button
                disabled={patients.data.offset + patients.data.limit >= patients.data.total}
                intent="secondary"
                onClick={() => setOffset(offset + pageSize)}
                size="sm"
              >
                Next
              </Button>
            </div>
          </section>
          {rows.length === 0 ? <EmptyState title="No patients match these filters" detail="Adjust the search text or clear the active filters." /> : null}
          {selected ? <PatientSheet patient={selected} /> : null}
        </>
      ) : null}
    </WorkbenchFrame>
  );
}

function ClaimsSurface() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(searchParams.get("status") ?? "denied");
  const [ageFilter, setAgeFilter] = useState(searchParams.get("age") ?? "all");
  const [sortKey, setSortKey] = useState<keyof ClaimRow>("age_days");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [highlightedClaimId, setHighlightedClaimId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ClaimRow | null>(null);
  const claims = useQuery({
    queryKey: ["workbench-claims", status, search, ageFilter],
    queryFn: () =>
      fetchJson<ClaimResponse>(
        `/api/workbench/claims?status=${status}&search=${encodeURIComponent(search)}&age=${ageFilter}`
      ),
    retry: false
  });
  const deniedClaims = useQuery({
    queryKey: ["workbench-denied-claims"],
    queryFn: () => fetchJson<ClaimResponse>("/api/workbench/claims?status=denied"),
    retry: false
  });
  const readyClaims = useQuery({
    queryKey: ["workbench-ready-claims"],
    queryFn: () => fetchJson<ClaimResponse>("/api/workbench/claims?status=ready"),
    retry: false
  });
  const aging61Claims = useQuery({
    queryKey: ["workbench-aging-61-90-claims"],
    queryFn: () => fetchJson<ClaimResponse>("/api/workbench/claims?status=all&age=61-90"),
    retry: false
  });
  const aging90Claims = useQuery({
    queryKey: ["workbench-aging-90-claims"],
    queryFn: () => fetchJson<ClaimResponse>("/api/workbench/claims?status=all&age=90%2B"),
    retry: false
  });
  const rows = useMemo(
    () => sortRows(claims.data?.claims ?? [], sortKey, direction),
    [claims.data?.claims, direction, sortKey]
  );
  const deniedRows = deniedClaims.data?.claims ?? [];
  const readyRows = readyClaims.data?.claims ?? [];
  const agingRows = [...(aging61Claims.data?.claims ?? []), ...(aging90Claims.data?.claims ?? [])];
  const deniedAtRisk = claimBalance(deniedRows);
  const agingAtRisk = claimBalance(agingRows);
  const readyToPost = claimBalance(readyRows);
  const firstSelectedClaim = rows.find((claim) => selectedIds.has(claim.id)) ?? null;
  const selectedClaimIds = Array.from(selectedIds);

  useEffect(() => {
    function onMutated(event: Event) {
      const detailValue = (event as CustomEvent<{ resource?: string }>).detail;
      if (detailValue?.resource === "claims") {
        void claims.refetch();
      }
    }
    window.addEventListener("denta-copilot-mutated", onMutated);
    return () => window.removeEventListener("denta-copilot-mutated", onMutated);
  }, [claims.refetch]);

  function handleCitationSelect(citation: PracticeCitation) {
    if (citation.table !== "claims") {
      return;
    }
    setHighlightedClaimId(citation.pk);
    const sourceRow = rows.find((claim) => claim.id === citation.pk);
    if (sourceRow) {
      setDetail(sourceRow);
    }
  }

  return (
    <WorkbenchFrame
      context="I can see denied and ready claims, aging risk, and the selected claim."
      currentPath="/claims"
      onCitationSelect={handleCitationSelect}
      selectedResourceId={firstSelectedClaim?.id ?? null}
      selectedResourceLabel={firstSelectedClaim?.claim_number ?? null}
      title="Claims"
    >
      <Header title="Claims" subtitle="Money at risk, denial follow-up, and ready-to-post claims in one queue." />
      <section className={styles.riskPanel} aria-label="Money at risk">
        <div className={styles.riskMetric}>
          <span>Money at risk</span>
          <strong className={styles.num}>{formatMoney(deniedAtRisk)}</strong>
          <small>{deniedRows.length} denied claims</small>
        </div>
        <div className={styles.riskMetric}>
          <span>Aging 60+</span>
          <strong className={styles.num}>{formatMoney(agingAtRisk)}</strong>
          <small>{agingRows.length} open claims</small>
        </div>
        <div className={styles.riskMetric}>
          <span>Ready to post</span>
          <strong className={styles.num}>{formatMoney(readyToPost)}</strong>
          <small>{readyRows.length} claims</small>
        </div>
        <div className={styles.actions}>
          <Button
            onClick={() =>
              sendCopilotCommand({
                message: "Appeal the denied Delta Dental claims",
                mode: "claimBatchAppeal"
              })
            }
            size="sm"
          >
            Appeal all
          </Button>
          <Button
            intent="secondary"
            onClick={() =>
              sendCopilotCommand({
                message: "Post all ready claims",
                mode: "claimBatchPost"
              })
            }
            size="sm"
          >
            Post ready
          </Button>
        </div>
      </section>
      <section className={styles.tabs} aria-label="Claim status">
        {["denied", "ready", "submitted", "paid", "appealed", "all"].map((item) => (
          <button
            aria-pressed={status === item}
            className={styles.tab}
            key={item}
            onClick={() => setStatus(item)}
            type="button"
          >
            {titleCase(item)}
          </button>
        ))}
        <label className={styles.searchLabel}>
          <span>Search patient or carrier</span>
          <input
            aria-label="Search patient or carrier"
            className={styles.search}
            onChange={(event) => setSearch(event.target.value)}
            type="search"
            value={search}
          />
        </label>
        <label className={styles.searchLabel}>
          <span>Age</span>
          <select
            aria-label="Claim age"
            className={styles.search}
            onChange={(event) => setAgeFilter(event.currentTarget.value)}
            value={ageFilter}
          >
            <option value="all">All ages</option>
            <option value="31-60">31-60 days</option>
            <option value="61-90">61-90 days</option>
            <option value="90+">90+ days</option>
          </select>
        </label>
      </section>
      {selectedIds.size > 0 ? (
        <section className={styles.selectedBar}>
          <strong>{selectedIds.size} claims selected</strong>
          <div className={styles.actions}>
            <Button
              onClick={() => {
                if (selectedClaimIds.length > 0) {
                  sendCopilotCommand({
                    claimIds: selectedClaimIds,
                    message: `post ${selectedClaimIds.length} selected claims`,
                    mode: "claimBatchPost"
                  });
                }
              }}
              size="sm"
            >
              Post selected claims
            </Button>
            <Button
              intent="secondary"
              onClick={() => {
                if (selectedClaimIds.length > 0) {
                  sendCopilotCommand({
                    claimIds: selectedClaimIds,
                    message: `draft appeals for ${selectedClaimIds.length} selected claims`,
                    mode: "claimBatchAppeal"
                  });
                }
              }}
              size="sm"
            >
              Draft appeals
            </Button>
          </div>
        </section>
      ) : null}
      {renderQueryState(claims, "Claim rows could not load", "Check the claims workbench API and retry.")}
      {claims.data ? (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Select</th>
                  <SortableHeader label="Claim" active={sortKey === "claim_number"} onClick={() => toggleSort("claim_number", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Patient" active={sortKey === "patient_name"} onClick={() => toggleSort("patient_name", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Provider" active={sortKey === "provider"} onClick={() => toggleSort("provider", sortKey, direction, setSortKey, setDirection)} />
                  <th>Carrier</th>
                  <SortableHeader label="Amount" active={sortKey === "amount_cents"} onClick={() => toggleSort("amount_cents", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Status" active={sortKey === "status"} onClick={() => toggleSort("status", sortKey, direction, setSortKey, setDirection)} />
                  <SortableHeader label="Age" active={sortKey === "age_days"} onClick={() => toggleSort("age_days", sortKey, direction, setSortKey, setDirection)} />
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((claim) => (
                  <tr
                    aria-current={highlightedClaimId === claim.id ? "true" : undefined}
                    className={highlightedClaimId === claim.id ? styles.highlightedRow : undefined}
                    data-claim-id={claim.id}
                    data-source-row={`claims:${claim.id}`}
                    key={claim.id}
                  >
                    <td>
                      <input
                        aria-label={`Select claim ${claim.claim_number}`}
                        checked={selectedIds.has(claim.id)}
                        onChange={() => setSelectedIds(toggleSet(selectedIds, claim.id))}
                        type="checkbox"
                      />
                    </td>
                    <td><button className={`${styles.rowButton} ${styles.num}`} onClick={() => setDetail(claim)} type="button">{claim.claim_number}</button></td>
                    <td>{claim.patient_name}</td>
                    <td>{claim.provider ?? "Unassigned"}</td>
                    <td>{claim.carrier ?? "No carrier"}</td>
                    <td className={styles.num}>{formatMoney(claim.amount_cents)}</td>
                    <td><StatusPill status={claim.status} /></td>
                    <td className={styles.num}>{claim.age_days ?? "—"}d</td>
                    <td>
                      <ClaimRowAction claim={claim} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 ? <EmptyState title="No claims match these filters" detail="Change the status tab, carrier search, or age filter." /> : null}
          {detail ? <ClaimSheet claim={detail} /> : null}
        </>
      ) : null}
    </WorkbenchFrame>
  );
}

function WorkbenchFrame({
  children,
  context,
  currentPath,
  onCitationSelect,
  selectedResourceId,
  selectedResourceLabel,
  title
}: {
  children: ReactNode;
  context: string;
  currentPath: string;
  onCitationSelect?: (citation: PracticeCitation) => void;
  selectedResourceId?: string | null;
  selectedResourceLabel?: string | null;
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
          context={context}
          currentPath={currentPath}
          onCitationSelect={onCitationSelect}
          selectedResourceId={selectedResourceId}
          selectedResourceLabel={selectedResourceLabel}
        />
      }
    >
      <section className={styles.surface}>{children}</section>
    </ProductShell>
  );
}

function Header({ action, subtitle, title }: { action?: ReactNode; subtitle: string; title: string }) {
  return (
    <header className={styles.header}>
      <div>
        <nav aria-label="Breadcrumb">Practice / {title}</nav>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {action}
    </header>
  );
}

function ScheduleCell({
  appointments,
  gaps,
  onSelect,
  operatoryId,
  timeLabel
}: {
  appointments: ScheduleAppointment[];
  gaps: ScheduleGap[];
  onSelect: (item: ScheduleAppointment | ScheduleGap) => void;
  operatoryId: string;
  timeLabel: string;
}) {
  const minute = timeToMinute(timeLabel);
  const appointment = appointments.find((row) => row.operatory_id === operatoryId && minuteInRange(minute, row.starts_at, row.ends_at));
  if (appointment) {
    if (slotAnchorMinute(appointment.starts_at) !== minute) {
      return <span className={styles.continuation}>continuation</span>;
    }
    return (
      <button className={styles.appointmentButton} onClick={() => onSelect(appointment)} type="button">
        <strong>{appointment.patient_name}</strong>
        <span>{appointment.cdt_codes.slice(0, 2).join(", ") || appointment.status}</span>
        <span className={styles.num}>{formatMoney(appointment.production_cents)}</span>
      </button>
    );
  }
  const gap = gaps.find((row) => row.operatory_id === operatoryId && minuteInRange(minute, row.starts_at, row.ends_at));
  if (gap) {
    if (slotAnchorMinute(gap.starts_at) !== minute) {
      return <span className={styles.continuation}>available</span>;
    }
    return (
      <button className={styles.gapButton} onClick={() => onSelect(gap)} type="button">
        <strong>GAP {gap.duration_min}m</strong>
        <span>{gap.kind}</span>
        <span className={styles.num}>~{formatMoney(gap.estimated_production_cents)}</span>
      </button>
    );
  }
  return <span className={styles.meta}>available</span>;
}

function ScheduleSheet({ item }: { item: ScheduleAppointment | ScheduleGap }) {
  const isAppointment = "patient_name" in item;
  return (
    <section className={styles.sheet}>
      <h2>{isAppointment ? "Appointment detail" : "Gap detail"}</h2>
      <div className={styles.sheetGrid}>
        {isAppointment ? (
          <>
            <Detail label="Patient" value={item.patient_name} />
            <Detail label="Provider" value={item.provider_name} />
            <Detail label="Operatory" value={item.operatory} />
            <Detail label="Codes" value={item.cdt_codes.join(", ") || "No procedures attached"} />
            <Detail label="Production" value={formatMoney(item.production_cents)} />
          </>
        ) : (
          <>
            <Detail label="Operatory" value={item.operatory} />
            <Detail label="Start" value={formatTime(item.starts_at)} />
            <Detail label="Duration" value={`${item.duration_min} minutes`} />
            <Detail label="Type" value={item.kind} />
            <Detail label="Expected value" value={formatMoney(item.estimated_production_cents)} />
          </>
        )}
      </div>
    </section>
  );
}

function PatientSheet({ patient }: { patient: PatientRow }) {
  return (
    <section className={styles.sheet}>
      <h2>Patient detail</h2>
      <div className={styles.sheetGrid}>
        <Detail label="Patient" value={patient.patient_name} />
        <Detail label="Age" value={patient.age?.toString() ?? "Not recorded"} />
        <Detail label="Status" value={titleCase(patient.status)} />
        <Detail label="Last visit" value={shortDate(patient.last_visit)} />
        <Detail label="Next appointment" value={shortDate(patient.next_appointment)} />
        <Detail label="Next recall" value={shortDate(patient.next_recall)} />
        <Detail label="Provider" value={patient.provider ?? "Unassigned"} />
        <Detail label="Insurance" value={patient.insurance ?? "Self-pay"} />
        <Detail label="Recall" value={patient.recall_status} />
        <Detail label="Outstanding balance" value={formatMoney(patient.balance_cents)} />
        <Detail label="Unscheduled treatment" value={formatMoney(patient.unscheduled_treatment_cents)} />
        <Detail label="Completed visits" value={patient.completed_visit_count.toString()} />
        <Detail label="Open claims" value={patient.open_claim_count.toString()} />
      </div>
    </section>
  );
}

function ClaimSheet({ claim }: { claim: ClaimRow }) {
  return (
    <section className={styles.sheet}>
      <h2>Claim detail</h2>
      <div className={styles.sheetGrid}>
        <Detail label="Claim" value={claim.claim_number} />
        <Detail label="Patient" value={claim.patient_name} />
        <Detail label="Provider" value={claim.provider ?? "Unassigned"} />
        <Detail label="Carrier" value={claim.carrier ?? "No carrier"} />
        <Detail label="Amount" value={formatMoney(claim.amount_cents)} />
        <Detail label="Paid" value={formatMoney(claim.paid_cents)} />
        <Detail label="Lines" value={claim.line_count.toString()} />
      </div>
      {(claim.line_items ?? []).length > 0 ? (
        <table className={styles.detailTable}>
          <thead>
            <tr>
              <th>CDT</th>
              <th>Tooth</th>
              <th>Billed</th>
              <th>Paid</th>
            </tr>
          </thead>
          <tbody>
            {(claim.line_items ?? []).map((line) => (
              <tr key={line.procedure_id}>
                <td>{line.cdt_code}</td>
                <td>{[line.tooth, line.surface].filter(Boolean).join(" ") || "none"}</td>
                <td className={styles.num}>{formatMoney(line.billed_cents)}</td>
                <td className={styles.num}>{formatMoney(line.paid_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <span>
      {label}
      <strong>{value}</strong>
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={styles.statusPill}>
      <span className={styles.statusDot} data-tone={statusTone(status)} />
      {titleCase(status)}
    </span>
  );
}

function ClaimRowAction({ claim }: { claim: ClaimRow }) {
  if (claim.status === "denied") {
    return (
      <button
        className={styles.inlineAction}
        onClick={() =>
          sendCopilotCommand({
            claimIds: [claim.id],
            message: `draft an appeal for claim ${claim.claim_number}`,
            mode: "claimBatchAppeal"
          })
        }
        type="button"
      >
        Appeal
      </button>
    );
  }
  if (["draft", "ready"].includes(claim.status)) {
    return (
      <button
        className={styles.inlineAction}
        onClick={() =>
          sendCopilotCommand({
            claimIds: [claim.id],
            message: `post claim ${claim.claim_number}`,
            mode: "claimBatchPost"
          })
        }
        type="button"
      >
        Post
      </button>
    );
  }
  return <span className={styles.meta}>Reviewed</span>;
}

function SortableHeader({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <th>
      <button onClick={onClick} type="button">
        {label} {active ? "sorted" : "sort"}
      </button>
    </th>
  );
}

function renderQueryState(query: { isError: boolean; isLoading: boolean; refetch: () => unknown }, title: string, detail: string) {
  if (query.isLoading) {
    return <LoadingSkeleton rows={5} />;
  }
  if (query.isError) {
    return <EmptyState title={title} detail={detail} action={<Button onClick={() => void query.refetch()}>Retry</Button>} />;
  }
  return null;
}

function toggleSort<RowKey extends string>(
  key: RowKey,
  current: RowKey,
  direction: SortDirection,
  setKey: (key: RowKey) => void,
  setDirection: (direction: SortDirection) => void
) {
  if (key === current) {
    setDirection(direction === "asc" ? "desc" : "asc");
  } else {
    setKey(key);
    setDirection("asc");
  }
}

function sortRows<Row extends Record<string, unknown>>(rows: Row[], key: keyof Row, direction: SortDirection): Row[] {
  return [...rows].sort((a, b) => {
    const left = a[key];
    const right = b[key];
    const leftValue = typeof left === "number" ? left : String(left ?? "");
    const rightValue = typeof right === "number" ? right : String(right ?? "");
    const result = leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
    return direction === "asc" ? result : -result;
  });
}

function toggleSet(values: Set<string>, value: string): Set<string> {
  const next = new Set(values);
  if (next.has(value)) {
    next.delete(value);
  } else {
    next.add(value);
  }
  return next;
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Request failed with ${response.status}`);
  }
  return (await response.json()) as T;
}

function shiftScheduleDate(
  currentDate: string | undefined,
  dayDelta: number,
  setSelectedDate: (value: string) => void,
  setSelected: (value: ScheduleAppointment | ScheduleGap | null) => void
) {
  const base = new Date(`${currentDate ?? "2026-05-15"}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + dayDelta);
  setSelected(null);
  setSelectedDate(base.toISOString().slice(0, 10));
}

function timeRows() {
  const rows: string[] = [];
  for (let hour = 8; hour <= 16; hour += 1) {
    rows.push(`${hour}:00`);
    rows.push(`${hour}:30`);
  }
  return rows;
}

function timeToMinute(label: string) {
  const parts = label.split(":").map(Number);
  const hour = parts[0] ?? 0;
  const minute = parts[1] ?? 0;
  return hour * 60 + minute;
}

function minuteInRange(minute: number, startsAt: string, endsAt: string) {
  const start = timeToMinute(formatTime(startsAt));
  const end = timeToMinute(formatTime(endsAt));
  const slotEnd = minute + 30;
  return minute < end && slotEnd > start;
}

function slotAnchorMinute(startsAt: string) {
  const start = timeToMinute(formatTime(startsAt));
  return Math.floor(start / 30) * 30;
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hour12: false,
    minute: "2-digit",
    timeZone: "UTC"
  }).format(new Date(value));
}

function formatLongDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeZone: "UTC"
  }).format(new Date(`${value}T12:00:00Z`));
}

function shortDate(value: string | null) {
  if (!value) {
    return "none";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${value}T12:00:00Z`));
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}

function claimBalance(claims: ClaimRow[]) {
  return claims.reduce((total, claim) => total + Math.max(claim.amount_cents - claim.paid_cents, 0), 0);
}

function statusTone(status: string) {
  if (["paid", "scheduled", "completed"].includes(status)) {
    return "positive";
  }
  if (["denied", "no_show", "same_day_cancel"].includes(status)) {
    return "danger";
  }
  if (["appealed", "ready", "submitted", "due"].includes(status)) {
    return "warning";
  }
  return "neutral";
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
