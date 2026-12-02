import type { Metadata } from "next";
import { ReviewQueueView } from "@/features/publishing/review-queue-view";

export const metadata: Metadata = {
  title: "Review Queue",
};

export default function ReviewQueuePage() {
  return <ReviewQueueView />;
}
