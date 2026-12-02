import type { Metadata } from "next";
import { ScheduledPublicationsView } from "@/features/publishing/scheduled-publications-view";

export const metadata: Metadata = {
  title: "Scheduled Publications",
};

export default function ScheduledPublicationsPage() {
  return <ScheduledPublicationsView />;
}
