import type { ReactNode } from "react";
import { Icon } from "@/components/shared/icon";

export function EmptyState({
  title = "Nothing here yet",
  description = "Try another search or create your first record.",
  children,
}: {
  title?: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 p-14 text-center">
      <span className="mb-1 rounded-xl bg-brand-soft p-4 text-brand">
        <Icon name="box" size={26} />
      </span>
      <h3 className="font-semibold">{title}</h3>
      <p className="max-w-sm text-sm text-subtle">{description}</p>
      {children}
    </div>
  );
}
