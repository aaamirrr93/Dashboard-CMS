import type { ReactNode } from "react";

/**
 * Administration pages are gated per screen by the workspace route guard
 * (see `components/layout/route-guard.tsx`), because each screen needs its own
 * backend permission (users:read, roles:read, webhooks:read, ...).
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
