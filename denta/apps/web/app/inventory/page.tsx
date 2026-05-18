import { ProductPageShell } from "../ProductPageShell";
import { PreviewSurface } from "../PreviewSurface";

export default function InventoryPage() {
  return (
    <ProductPageShell
      currentPath="/inventory"
      title="Inventory"
      description="I don't have live inventory counts yet - that wiring is in our pipeline. I can show QBO vendor spend patterns and draft the reorder workflow."
    >
      <PreviewSurface
        feature="inventory"
        kicker="Inventory Preview"
        screen="InventoryHome"
        title="Inventory wiring stays honest until supplier spend and count sources are connected."
      />
    </ProductPageShell>
  );
}
