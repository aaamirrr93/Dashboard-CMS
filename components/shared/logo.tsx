import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-violet-600 text-white",
        className,
      )}
      aria-hidden="true"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M5 5h14v5H10v4h7v5H5V5Z" fill="currentColor" />
        <path d="M10 10h9v4h-9z" fill="currentColor" fillOpacity=".45" />
      </svg>
    </span>
  );
}

export function Wordmark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Logo />
      {!collapsed && (
        <>
          <span className="text-[26px] font-bold tracking-[-1.2px]">forma</span>
          <span className="mt-1 rounded border border-line px-1.5 py-0.5 text-xs font-semibold tracking-widest">
            CMS
          </span>
        </>
      )}
    </span>
  );
}
