import { ProductPageShell } from "../ProductPageShell";

export const metadata = {
  title: "Schedule | Denta"
};

export default function SchedulePage() {
  return (
    <ProductPageShell
      currentPath="/schedule"
      title="Schedule"
      description="Operatory columns, appointment detail sheets, and gap-filling workflows will bind to Open Dental appointment rows."
    />
  );
}
