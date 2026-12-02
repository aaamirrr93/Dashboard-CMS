import type { Metadata } from "next";
import { MenusView } from "@/features/administration/menus-view";

export const metadata: Metadata = {
  title: "Menus",
};

export default function MenusPage() {
  return <MenusView />;
}
