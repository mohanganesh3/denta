import { ProductPageShell } from "../ProductPageShell";

export const metadata = {
  title: "Recall | Denta"
};

export default function RecallPage() {
  return (
    <ProductPageShell
      currentPath="/recall"
      title="Recall"
      description="Recall scoring, outbound block selection, and VoiceAgent call queues will bind to recall, appointment, and treatment-plan evidence."
    />
  );
}
