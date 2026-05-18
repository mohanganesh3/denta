import { ProductPageShell } from "../ProductPageShell";
import { PreviewSurface } from "../PreviewSurface";

export default function PayrollPreviewPage() {
  return (
    <ProductPageShell
      currentPath="/payroll"
      title="Payroll"
      description="I don't have payroll posting approval yet - here's what I CAN do: build a dental-aware payroll preview and export approved totals to QuickBooks."
    >
      <PreviewSurface
        feature="payroll"
        kicker="Payroll Preview"
        screen="PayrollPreview"
        title="Payroll posting stays gated while the dental-aware preview is assembled."
      />
    </ProductPageShell>
  );
}
