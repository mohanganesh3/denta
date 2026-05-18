import { ProductPageShell } from "../ProductPageShell";
import ReportsClient from "./ReportsClient";

export default function ReportsPage() {
  return (
    <ProductPageShell
      currentPath="/reports"
      title="Reports"
      description="Daysheets, month-close packets, P and L reports, AR aging, and QBO posting proposals will stay source-cited and HITL-gated."
    >
      <ReportsClient />
    </ProductPageShell>
  );
}
