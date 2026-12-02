import type { InputHTMLAttributes } from "react";
import { Icon } from "@/components/shared/icon";
import { fieldClass } from "@/components/shared/form-field";
import { cn } from "@/lib/utils";

export function SearchField({
  value,
  onChange,
  placeholder = "Search...",
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-0">
      <span className="pointer-events-none absolute start-3 top-3.5 text-subtle">
        <Icon name="search" size={16} />
      </span>
      <input
        {...props}
        aria-label={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={cn(fieldClass, "ps-10", className)}
      />
    </div>
  );
}
