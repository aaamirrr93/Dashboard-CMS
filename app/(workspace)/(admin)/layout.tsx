import type { ReactNode } from "react";
import { RoleGate } from "@/components/shared/role-gate";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <RoleGate>{children}</RoleGate>;
}
