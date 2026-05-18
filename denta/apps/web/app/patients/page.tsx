import { ProductPageShell } from "../ProductPageShell";

export const metadata = {
  title: "Patients | Denta"
};

export default function PatientsPage() {
  return (
    <ProductPageShell
      currentPath="/patients"
      title="Patients"
      description="Search, visit history, treatment plans, insurance context, and recall status will render from tenant-scoped Open Dental cache rows."
    />
  );
}
