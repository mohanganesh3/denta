import { ProductPageShell } from "../ProductPageShell";
import ReportsClient from "./ReportsClient";

export default function ReportsPage() {
  return (
    <ProductPageShell
      currentPath="/reports"
      title="Reports"
      description="Close today, build May month-close, and hold every financial post for approval."
    >
      <ReportsClient />
    </ProductPageShell>
  );
}
