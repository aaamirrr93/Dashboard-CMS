"use client";

import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { findNavItem } from "@/config/navigation";

export type HeaderPopup = "profile" | "notifications" | "";

export function WorkspaceHeader({
  onToggleSidebar,
  onOpenSearch,
  onToggleProfile,
  onToggleNotifications,
  popup,
  unread,
}: {
  onToggleSidebar: () => void;
  onOpenSearch: () => void;
  onToggleProfile: () => void;
  onToggleNotifications: () => void;
  popup: HeaderPopup;
  unread: boolean;
}) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const screen = findNavItem(pathname)?.label ?? "Dashboard";

  return (
    <header className="sticky top-0 z-20 flex h-[67px] items-center justify-between gap-4 border-b border-line bg-surface px-5 md:px-8">
      <div className="flex min-w-0 items-center gap-4">
        <button
          type="button"
          aria-label="Toggle sidebar"
          className="flex size-11 items-center justify-center text-subtle"
          onClick={onToggleSidebar}
        >
          <span className="rounded-[10px] border border-line bg-surface p-1.5">
            <Icon name="panel" size={18} />
          </span>
        </button>
        <span className="hidden text-sm text-subtle md:inline">Workspace</span>
        <span className="hidden text-subtle md:inline">/</span>
        <span className="truncate text-sm font-medium">{screen}</span>
      </div>

      <div className="flex items-center gap-1 md:gap-3">
        <button
          type="button"
          onClick={onOpenSearch}
          className="me-2 hidden min-h-9 w-56 items-center gap-2 rounded-md border border-line bg-canvas px-3 text-sm text-subtle xl:flex"
        >
          <Icon name="search" size={16} />
          <span className="flex-1 text-start">Search anything...</span>
          <kbd className="rounded border border-line px-1 text-xs">⌘ K</kbd>
        </button>
        <button
          type="button"
          onClick={() =>
            setTheme(resolvedTheme === "dark" ? "light" : "dark")
          }
          aria-label="Toggle color theme"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
        >
          <Icon name="moon" size={19} className="dark:hidden" />
          <Icon name="sun" size={19} className="hidden dark:block" />
        </button>
        <button
          type="button"
          onClick={onToggleNotifications}
          aria-label="Notifications"
          aria-expanded={popup === "notifications"}
          className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
        >
          <Icon name="bell" size={19} />
          {unread && (
            <span className="absolute end-3 top-2.5 size-1.5 rounded-full bg-violet-600 ring-2 ring-surface" />
          )}
        </button>
        <span className="mx-2 h-5 w-px bg-line" />
        <button
          type="button"
          aria-label="Open profile menu"
          onClick={onToggleProfile}
          className="min-h-11"
        >
          <Avatar name="Alex Morgan" />
        </button>
      </div>
    </header>
  );
}
