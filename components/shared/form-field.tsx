import type { ReactNode, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const fieldClass =
  "w-full min-h-11 rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink placeholder:text-subtle/70";

export function FormField({
  label,
  htmlFor,
  help,
  error,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  help?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("text-sm font-medium", className)}>
      <label htmlFor={htmlFor} className="block">
        {label}
        {required && <span className="ms-1 text-red-600">*</span>}
      </label>
      <div className="mt-2">{children}</div>
      {help && (
        <span className="mt-1.5 block text-xs font-normal text-subtle">
          {help}
        </span>
      )}
      {error && (
        <span
          role="alert"
          className="mt-1.5 block text-xs font-normal text-red-600"
        >
          {error}
        </span>
      )}
    </div>
  );
}

export function TextField({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(fieldClass, className)} />;
}

export function SelectField({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn(fieldClass, className)}>
      {children}
    </select>
  );
}

export function TextAreaField({
  className,
  rows = 3,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={rows}
      {...props}
      className={cn(fieldClass, "resize-y", className)}
    />
  );
}

export function CheckboxField({
  label,
  checked,
  onChange,
  name,
}: {
  label: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  name?: string;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        name={name}
        className="size-4 accent-violet-600"
        checked={checked}
        onChange={(event) => onChange?.(event.target.checked)}
      />
      {label}
    </label>
  );
}
