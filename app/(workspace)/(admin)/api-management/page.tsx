import type { Metadata } from "next";
import { ApiClientsView } from "@/features/administration/api-clients-view";

export const metadata: Metadata = {
  title: "API Management",
};

export default function ApiManagementPage() {
  return <ApiClientsView />;
}
