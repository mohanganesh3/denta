import { PreviewSurface } from "../PreviewSurface";

export default function InboundVoicePage() {
  return (
    <PreviewSurface
      feature="inbound_voice"
      kicker="Inbound Voice Preview"
      screen="InboundQueue"
      title="Inbound calls stay supervised until the phone bridge is connected."
    />
  );
}
