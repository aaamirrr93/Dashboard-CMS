"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/shared/icon";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export function RoleGate({ children }: { children: ReactNode }) {
  const { isAdmin, roleDefinition } = useWorkspace();

  if (isAdmin) return <>{children}</>;

  return (
    <div className="mx-auto max-w-xl rounded-[10px] border border-line bg-surface p-8 text-center">
      <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
        <Icon name="shield" size={24} />
      </span>
      <h1 className="text-lg font-semibold">Not available for this role</h1>
      <p className="mt-2 text-sm leading-6 text-subtle">
        You are previewing the workspace as{" "}
        {roleDefinition?.name ?? "a restricted role"}. Administration and content
        modeling screens require the Manage permission on Roles. This is a UI
        demonstration, not a security boundary.
      </p>
      <Link
        href="/"
        className={buttonVariants({ variant: "brand", size: "app", className: "mt-6" })}
      >
        Back to dashboard
      </Link>
    </div>
  );
}
