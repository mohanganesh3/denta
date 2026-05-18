import { ProductPageShell } from "../ProductPageShell";

export const metadata = {
  title: "Claims | Denta"
};

export default function ClaimsPage() {
  return (
    <ProductPageShell
      currentPath="/claims"
      title="Claims"
      description="The claims work queue will support filters, sortable rows, batch selection, claim details, and HITL posting through the ClaimsAgent."
    />
  );
}
