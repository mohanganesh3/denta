import type { Metadata } from "next";

import ProviderDetailClient from "./ProviderDetailClient";

export const metadata: Metadata = {
  title: "Provider Scorecard | Denta"
};

export default async function ProviderDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProviderDetailClient providerId={id} />;
}
