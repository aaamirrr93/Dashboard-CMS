import type { Metadata } from "next";
import { ContentManagerView } from "@/features/content/content-manager-view";

export const metadata: Metadata = {
  title: "Content Manager",
};

export default function ContentManagerPage() {
  return <ContentManagerView />;
}
