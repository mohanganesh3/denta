import { ProductPageShell } from "../ProductPageShell";
import { PreviewSurface } from "../PreviewSurface";

export default function InboundVoicePage() {
  return (
    <ProductPageShell
      currentPath="/voice"
      title="Inbound Voice"
      description="I don't have production telephony wired up yet - here's what I CAN do: run supervised call rehearsals and keep the SIP bridge path visible."
    >
      <PreviewSurface
        feature="inbound_voice"
        kicker="Inbound Voice Preview"
        screen="InboundQueue"
        title="Inbound calls stay supervised until the phone bridge is connected."
      />
    </ProductPageShell>
  );
}
