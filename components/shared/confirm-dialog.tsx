"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormField, SelectField, TextAreaField, TextField } from "@/components/shared/form-field";
import { Modal } from "@/components/shared/modal";
import {
  buildFormDefaults,
  buildFormSchema,
  type FieldSpec,
  type FormValues,
} from "@/schemas/forms";

export function ConfirmDialog({
  title,
  open,
  onOpenChange,
  description,
  confirmLabel = "Confirm",
  danger = false,
  fields,
  onSubmit,
  children,
  wide = false,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  description: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  fields?: FieldSpec[];
  onSubmit?: (values: FormValues) => void;
  children?: ReactNode;
  wide?: boolean;
}) {
  const schema = buildFormSchema(fields ?? []);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: buildFormDefaults(fields ?? []),
  });

  return (
    <Modal title={title} open={open} onOpenChange={onOpenChange} wide={wide}>
      <form
        className="space-y-5"
        onSubmit={form.handleSubmit((values) => {
          onSubmit?.(values);
          onOpenChange(false);
        })}
      >
        <div className="text-sm leading-6 text-subtle">{description}</div>
        {children}
        {(fields ?? []).map((field) => (
          <FormField
            key={field.name}
            label={field.label}
            htmlFor={`confirm-${field.name}`}
            required={field.required}
            help={field.help}
            error={form.formState.errors[field.name]?.message}
          >
            {field.type === "textarea" ? (
              <TextAreaField
                id={`confirm-${field.name}`}
                placeholder={field.placeholder}
                {...form.register(field.name)}
              />
            ) : field.type === "select" ? (
              <SelectField
                id={`confirm-${field.name}`}
                {...form.register(field.name)}
              >
                {(field.options ?? []).map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </SelectField>
            ) : (
              <TextField
                id={`confirm-${field.name}`}
                type={field.type ?? "text"}
                placeholder={field.placeholder}
                {...form.register(field.name)}
              />
            )}
          </FormField>
        ))}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="app"
            size="app"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={danger ? "danger" : "brand"}
            size="app"
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
