"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { Wordmark } from "@/components/shared/logo";
import { visibleNav } from "@/config/navigation";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { cn } from "@/lib/utils";

export function AppSidebar({
  collapsed,
  mobileOpen,
  onOpenDialog,
  onToggleProfile,
  onCloseMobile,
}: {
  collapsed: boolean;
  mobileOpen: boolean;
  onOpenDialog: (dialog: string) => void;
  onToggleProfile: () => void;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();
  const { entries, roleDefinition, can, sessionUser } = useWorkspace();
  const reviewCount = entries.filter((e) => e.status === "In Review").length;

  return (
    <aside
      className={cn(
        "fixed inset-y-0 start-0 z-40 flex flex-col border-e border-line bg-shell transition-all",
        collapsed ? "w-[84px]" : "w-[242px]",
        mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
      )}
    >
      <Link
        href="/"
        onClick={onCloseMobile}
        className={cn(
          "flex h-[79px] shrink-0 items-center gap-2.5 px-6",
          collapsed && "justify-center px-0",
        )}
        aria-label="Forma home"
      >
        <Wordmark collapsed={collapsed} />
      </Link>

      {!collapsed && (
        <button
          type="button"
          onClick={() => onOpenDialog("Workspace")}
          className="mx-4 mb-5 flex min-h-14 items-center gap-2.5 rounded-lg border border-line bg-surface px-3 text-start shadow-xs"
        >
          <span className="flex size-8 items-center justify-center rounded-md bg-violet-100 text-sm font-semibold text-violet-800">
            F
          </span>
          <span className="flex-1 text-sm font-medium">
            Main workspace
            <span className="block text-xs font-normal text-subtle">
              <span className="me-1 inline-block size-1.5 rounded-full bg-emerald-600" />
              Production
            </span>
          </span>
          <Icon name="chevrons" size={14} />
        </button>
      )}

      <nav
        aria-label="Main navigation"
        className="flex-1 overflow-y-auto px-3 pb-5"
      >
        {visibleNav(can).map((group) => (
          <div className="mb-4" key={group.name || "primary"}>
            {!collapsed && group.name && (
              <p className="mb-1.5 px-3 text-xs font-semibold tracking-[1.4px] text-subtle uppercase">
                {group.name}
              </p>
            )}
            {group.items.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  onClick={onCloseMobile}
                  className={cn(
                    "my-0.5 flex min-h-[39px] w-full items-center gap-3 rounded-md px-3 text-start text-sm transition-colors",
                    collapsed && "justify-center",
                    active
                      ? "bg-brand-soft font-semibold text-brand"
                      : "text-subtle hover:bg-elevated hover:text-ink",
                  )}
                >
                  <Icon name={item.icon} size={17} />
                  {!collapsed && (
                    <>
                      <span className="flex-1">{item.label}</span>
                      {item.label === "Review Queue" && (
                        <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-800">
                          {reviewCount}
                        </span>
                      )}
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="mx-4 mb-3 rounded-lg border border-line bg-surface p-3">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Workspace storage</span>
            <span className="text-subtle">2.4 / 10 GB</span>
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-line">
            <div className="h-full w-[24%] rounded-full bg-violet-500" />
          </div>
          <button
            type="button"
            onClick={() => onOpenDialog("Storage plan")}
            className="mt-1 min-h-8 text-xs text-brand"
          >
            Manage storage <span aria-hidden>↗</span>
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onToggleProfile}
        className="flex min-h-[70px] items-center gap-3 border-t border-line px-5 text-start"
      >
        <Avatar name={sessionUser?.name ?? "Alex Morgan"} />
        {!collapsed && (
          <>
            <span className="flex-1 text-sm font-medium">
              {sessionUser?.name ?? "Alex Morgan"}
              <span className="block text-xs font-normal text-subtle">
                {roleDefinition?.name ?? "Member"}
              </span>
            </span>
            <Icon name="chevrons" size={15} />
          </>
        )}
      </button>
    </aside>
  );
}
