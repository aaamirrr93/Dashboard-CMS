import type { Metadata } from "next";
import { ModelingView } from "@/features/content-modeling/modeling-view";

export const metadata: Metadata = {
  title: "Content Types",
};

export default function ContentTypesPage() {
  return <ModelingView componentMode={false} />;
}
