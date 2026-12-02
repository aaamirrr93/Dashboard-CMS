import type { Metadata } from "next";
import { ActivityLogsView } from "@/features/administration/activity-logs-view";

export const metadata: Metadata = {
  title: "Activity Logs",
};

export default function ActivityLogsPage() {
  return <ActivityLogsView />;
}
