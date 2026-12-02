"use client";

import { Icon } from "@/components/shared/icon";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export function Toaster() {
  const { toast, dismissToast } = useWorkspace();

  if (!toast) return null;

  return (
    <div
      role="status"
      className="fixed end-6 bottom-6 z-[80] flex max-w-sm items-center gap-3 rounded-xl border border-line bg-surface p-4 text-sm shadow-xl"
    >
      <span className="text-emerald-600">
        <Icon name="check" size={19} />
      </span>
      <span className="min-w-0">{toast}</span>
      <button
        type="button"
        aria-label="Dismiss message"
        className="ms-2"
        onClick={dismissToast}
      >
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
