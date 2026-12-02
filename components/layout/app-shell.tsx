"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AccountDialog } from "@/components/layout/account-dialogs";
import { WorkspaceFooter } from "@/components/layout/workspace-footer";
import {
  WorkspaceHeader,
  type HeaderPopup,
} from "@/components/layout/workspace-header";
import { WorkspaceSearch } from "@/components/layout/workspace-search";
import { Toaster } from "@/components/shared/toaster";
import { useWorkspace } from "@/features/workspace/workspace-provider";

const notifications = [
  { label: "A Guide to Modern Design needs review", href: "/review-queue" },
  {
    label: "Your content was approved",
    href: "/scheduled-publications",
  },
  {
    label: "Publication scheduled for tomorrow",
    href: "/scheduled-publications",
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { role, setRole, config, unread, markAllRead } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [popup, setPopup] = useState<HeaderPopup>("");
  const [dialog, setDialog] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") setPopup("");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function toggleSidebar() {
    if (window.innerWidth < 1024) setMobileOpen((open) => !open);
    else setCollapsed((value) => !value);
  }

  function toggleProfile() {
    setPopup((current) => (current === "profile" ? "" : "profile"));
  }

  function toggleNotifications() {
    markAllRead();
    setPopup((current) => (current === "notifications" ? "" : "notifications"));
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas font-sans text-ink">
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <AppSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onOpenDialog={setDialog}
        onToggleProfile={toggleProfile}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={
          collapsed
            ? "transition-all lg:ms-[84px]"
            : "transition-all lg:ms-[242px]"
        }
      >
        <WorkspaceHeader
          onToggleSidebar={toggleSidebar}
          onOpenSearch={() => setSearchOpen(true)}
          onToggleProfile={toggleProfile}
          onToggleNotifications={toggleNotifications}
          popup={popup}
          unread={unread}
        />

        {popup && (
          <div className="fixed end-6 top-[60px] z-50 w-80 rounded-xl border border-line bg-surface p-3 shadow-xl">
            {popup === "profile" ? (
              <>
                <div className="border-b border-line p-3">
                  <strong className="text-sm">Alex Morgan</strong>
                  <p className="text-sm text-subtle">alex@forma.workspace</p>
                </div>
                {["My Profile", "Change Password", "Logout"].map((label) => (
                  <button
                    key={label}
                    type="button"
                    className="flex min-h-11 w-full items-center rounded-md px-3 text-sm hover:bg-elevated"
                    onClick={() => {
                      setPopup("");
                      if (label === "Logout") router.push("/sign-in");
                      else setDialog(label);
                    }}
                  >
                    {label}
                  </button>
                ))}
                <label className="block border-t border-line p-3 text-xs text-subtle">
                  Preview permissions as
                  <select
                    aria-label="Preview role"
                    value={role}
                    onChange={(event) => {
                      void setRole(event.target.value);
                      setPopup("");
                      router.push("/");
                    }}
                    className="mt-2 min-h-11 w-full rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink"
                  >
                    {config.roles.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                  <span className="mt-2 block">
                    UI demonstration, not a security boundary.
                  </span>
                </label>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between p-2">
                  <strong className="text-sm">Notifications</strong>
                  <button
                    type="button"
                    className="min-h-11 text-xs text-brand"
                    onClick={markAllRead}
                  >
                    Mark all read
                  </button>
                </div>
                {notifications.map((item, index) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      markAllRead();
                      setPopup("");
                      router.push(item.href);
                    }}
                    className="flex min-h-16 w-full gap-3 border-t border-line p-3 text-start text-sm"
                  >
                    <span
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${
                        unread ? "bg-violet-500" : "bg-slate-300"
                      }`}
                    />
                    <span>
                      {item.label}
                      <span className="mt-1 block text-xs text-subtle">
                        {index + 1} hours ago
                      </span>
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        )}

        <main className="mx-auto max-w-[1600px] p-5 md:p-8 lg:px-9 lg:py-8">
          {children}
        </main>

        <WorkspaceFooter />
      </div>

      <Toaster />
      <WorkspaceSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AccountDialog
        dialog={dialog}
        onOpenChange={(open) => setDialog(open ? dialog : "")}
      />
    </div>
  );
}
