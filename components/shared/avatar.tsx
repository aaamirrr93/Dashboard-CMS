import { cn } from "@/lib/utils";

const palettes = [
  { match: "Alex", className: "bg-[#eaded1] text-[#73523a]" },
  { match: "Jamie", className: "bg-[#e3ddf6] text-[#69529b]" },
  { match: "", className: "bg-[#d9e9de] text-[#446850]" },
];

export function Avatar({
  name,
  small = false,
}: {
  name: string;
  small?: boolean;
}) {
  const palette =
    palettes.find((entry) => name.startsWith(entry.match)) ?? palettes[2];
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        small ? "size-6" : "size-8",
        palette.className,
      )}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
