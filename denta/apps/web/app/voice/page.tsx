import { ProductPageShell } from "../ProductPageShell";
import VoiceClient from "./VoiceClient";

export default function VoicePage() {
  return (
    <ProductPageShell
      currentPath="/voice"
      title="Voice"
      description="Run supervised recall calls, keep a live transcript, take over when needed, and approve any appointment before it is booked."
    >
      <VoiceClient />
    </ProductPageShell>
  );
}
