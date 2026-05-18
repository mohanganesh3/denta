import { ProductPageShell } from "../ProductPageShell";
import VoiceClient from "./VoiceClient";

export default function VoicePage() {
  return (
    <ProductPageShell
      currentPath="/voice"
      title="Voice"
      description="Outbound call queues, live transcripts, manual takeover, hand-back, and VoiceConfirm HITL will use Sarvam through server-side proxies."
    >
      <VoiceClient />
    </ProductPageShell>
  );
}
