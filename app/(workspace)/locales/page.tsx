import type { Metadata } from "next";
import { LocalesView } from "@/features/administration/locales-view";

export const metadata: Metadata = {
  title: "Locales",
};

export default function LocalesPage() {
  return <LocalesView />;
}
