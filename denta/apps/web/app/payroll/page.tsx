const fallbackDialog =
  "I don't have Gusto demo credentials yet - here's what I CAN do: build the dental payroll preview shape from Open Dental hours, keep payroll posting gated, and export approved totals to a QBO JournalEntry once accounting is connected.";

export const metadata = {
  title: "Payroll Preview | Denta Clone"
};

export default function PayrollPreviewPage() {
  return (
    <main className="payroll-shell">
      <section className="payroll-main" data-screen="PayrollPreview">
        <p className="eyebrow">PayrollPreview</p>
        <h1 className="payroll-title">Payroll stays gated until Gusto is connected.</h1>
        <p className="payroll-dialog">{fallbackDialog}</p>
        <div className="payroll-rail" aria-label="Payroll preview state">
          <div>
            <span>Gusto demo reads</span>
            <strong>Waiting for credentials</strong>
          </div>
          <div>
            <span>Dental logic</span>
            <strong>Open Dental hours to QBO JournalEntry</strong>
          </div>
          <div data-screen="ApprovalGate">
            <span>Posting</span>
            <strong>Blocked behind approval</strong>
          </div>
        </div>
      </section>
    </main>
  );
}
