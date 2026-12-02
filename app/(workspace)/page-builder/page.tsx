import type { Metadata } from "next";
import { PageBuilderView } from "@/features/page-builder/page-builder-view";

export const metadata: Metadata = {
  title: "Page Builder",
};

export default function PageBuilderPage() {
  return <PageBuilderView />;
}
