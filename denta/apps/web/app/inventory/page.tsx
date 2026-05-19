import { ProductPageShell } from "../ProductPageShell";
import { PreviewSurface } from "../PreviewSurface";

export default function InventoryPage() {
  return (
    <ProductPageShell
      currentPath="/inventory"
      title="Inventory"
      description="Supplier spend is useful now; live operatory counts stay in the pipeline until scanner or count data is connected."
    >
      <PreviewSurface
        feature="inventory"
        kicker="Inventory Preview"
        screen="InventoryHome"
        title="Supply spending and reorder workflow"
      />
    </ProductPageShell>
  );
}
