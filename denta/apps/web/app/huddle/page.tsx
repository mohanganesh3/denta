import { redirect } from "next/navigation";

export const metadata = {
  title: "Dashboard | Denta"
};

export default function HuddlePage() {
  redirect("/dashboard");
}
