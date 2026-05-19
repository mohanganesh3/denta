import { ProductPageShell } from "../ProductPageShell";
import { PreviewSurface } from "../PreviewSurface";

export default function PayrollPreviewPage() {
  return (
    <ProductPageShell
      currentPath="/payroll"
      title="Payroll"
      description="Build the review packet from dental hours and compensation rules; payroll posting remains gated."
    >
      <PreviewSurface
        feature="payroll"
        kicker="Payroll Preview"
        screen="PayrollPreview"
        title="Payroll review packet"
      />
    </ProductPageShell>
  );
}
