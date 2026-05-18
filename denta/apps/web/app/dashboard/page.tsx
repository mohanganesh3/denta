import { ProductPageShell } from "../ProductPageShell";

export const metadata = {
  title: "Dashboard | Denta"
};

export default function DashboardPage() {
  return (
    <ProductPageShell
      currentPath="/dashboard"
      title="Dashboard"
      description="The Goal 3 dashboard will bind KPI cards, charts, provider scorecards, schedule gaps, AR aging, and open claims to real source rows."
    />
  );
}
