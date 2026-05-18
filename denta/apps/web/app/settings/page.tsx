import { ProductPageShell } from "../ProductPageShell";

export const metadata = {
  title: "Settings | Denta"
};

export default function SettingsPage() {
  return (
    <ProductPageShell
      currentPath="/settings"
      title="Settings"
      description="Integration health, users, roles, locations, and agent preferences will be managed here without exposing provider secrets to the browser."
    />
  );
}
