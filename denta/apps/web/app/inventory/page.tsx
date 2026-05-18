import { ProductPageShell } from "../ProductPageShell";

export default function InventoryPage() {
  return (
    <ProductPageShell
      currentPath="/inventory"
      title="Inventory"
      description="I don't have live inventory counts yet - that wiring is in our pipeline. I can show QBO vendor spend patterns and draft the reorder workflow."
    />
  );
}
