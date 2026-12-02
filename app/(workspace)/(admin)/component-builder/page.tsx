import type { Metadata } from "next";
import { ModelingView } from "@/features/content-modeling/modeling-view";

export const metadata: Metadata = {
  title: "Components",
};

export default function ComponentBuilderPage() {
  return <ModelingView componentMode />;
}
