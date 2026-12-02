import { cn } from "@/lib/utils";

const tones: Record<string, string> = {
  positive: "bg-emerald-50 text-emerald-800 ring-emerald-200/60",
  warning: "bg-amber-50 text-amber-800 ring-amber-200/60",
  brand: "bg-violet-50 text-violet-800 ring-violet-200/60",
  negative: "bg-red-50 text-red-800 ring-red-200/60",
  neutral: "bg-slate-100 text-slate-600 ring-slate-200/70",
};

function toneFor(status: string) {
  if (["Published", "Active", "Approved", "Succeeded"].includes(status)) {
    return tones.positive;
  }
  if (["In Review", "Pending"].includes(status)) return tones.warning;
  if (status === "Scheduled") return tones.brand;
  if (["Failed", "Inactive"].includes(status)) return tones.negative;
  return tones.neutral;
}

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        toneFor(status),
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}
