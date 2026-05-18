import { ProductPageShell } from "../ProductPageShell";
import ReportsClient from "./ReportsClient";

export default function ReportsPage() {
  return (
    <ProductPageShell
      currentPath="/reports"
      title="Reports"
      description="Daysheets, Month-Close packets, P&L reports, AR Aging, and QBO posting proposals stay source-cited and HITL-gated."
    >
      <ReportsClient />
    </ProductPageShell>
  );
}
