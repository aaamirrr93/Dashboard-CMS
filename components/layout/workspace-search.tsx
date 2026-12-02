"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { canAccess, navItems } from "@/config/navigation";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export function WorkspaceSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { roleDefinition } = useWorkspace();
  const [query, setQuery] = useState("");
  const results = navItems
    .filter((item) => canAccess(roleDefinition, item))
    .filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));

  function go(href: string) {
    router.push(href);
    onOpenChange(false);
    setQuery("");
  }

  return (
    <Modal title="Search workspace" open={open} onOpenChange={onOpenChange}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (results[0]) go(results[0].href);
        }}
      >
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search modules..."
          aria-label="Search modules"
          className="min-h-11 w-full rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink"
        />
      </form>
      <div className="mt-3 max-h-80 overflow-auto">
        {results.map((item) => (
          <button
            key={item.href}
            type="button"
            onClick={() => go(item.href)}
            className="flex min-h-11 w-full items-center gap-3 rounded-md p-3 text-start text-sm hover:bg-elevated"
          >
            <Icon name={item.icon} size={17} />
            {item.label}
            <span className="ms-auto">↵</span>
          </button>
        ))}
        {results.length === 0 && (
          <p className="p-4 text-sm text-subtle">
            No module matches “{query}”. Try another search.
          </p>
        )}
      </div>
    </Modal>
  );
}
