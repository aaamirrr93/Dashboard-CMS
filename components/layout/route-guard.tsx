"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Icon } from "@/components/shared/icon";
import { buttonVariants } from "@/components/ui/button";
import { requiredPermissionFor } from "@/config/navigation";
import { useWorkspace } from "@/features/workspace/workspace-provider";

/**
 * Layout guard for the workspace.
 *
 * HTTP mode: an unauthenticated visitor is sent to the sign-in page, and every
 * screen checks the permission that the backend requires for it. Local mode:
 * no session exists, so only the preview role's permissions apply.
 */
export function RouteGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { mode, sessionStatus, can } = useWorkspace();
  const signedOut = mode === "http" && sessionStatus === "anonymous";

  useEffect(() => {
    if (signedOut) router.replace("/sign-in");
  }, [signedOut, router]);

  if (mode === "http" && sessionStatus !== "authenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-sm text-subtle">
        {sessionStatus === "anonymous"
          ? "Redirecting to sign in…"
          : "Checking your session…"}
      </div>
    );
  }

  const required = requiredPermissionFor(pathname);
  if (required && !can(required.module, required.action)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="mx-auto max-w-xl rounded-[10px] border border-line bg-surface p-8 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <Icon name="shield" size={24} />
          </span>
          <h1 className="text-lg font-semibold">Not available for your role</h1>
          <p className="mt-2 text-sm leading-6 text-subtle">
            This screen requires the{" "}
            <strong>
              {required.action} {required.module}
            </strong>{" "}
            permission. Ask an administrator for access.
          </p>
          <Link
            href="/"
            className={buttonVariants({
              variant: "brand",
              size: "app",
              className: "mt-6",
            })}
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
