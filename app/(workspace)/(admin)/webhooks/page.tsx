import type { Metadata } from "next";
import { WebhooksView } from "@/features/administration/webhooks-view";

export const metadata: Metadata = {
  title: "Webhooks",
};

export default function WebhooksPage() {
  return <WebhooksView />;
}
