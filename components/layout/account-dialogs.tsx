"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  FieldSpec,
  FormValues,
  buildFormDefaults,
  buildFormSchema,
  passwordFormSchema,
} from "@/schemas/forms";
import {
  FormField,
  SelectField,
  TextField,
} from "@/components/shared/form-field";
import { Modal } from "@/components/shared/modal";
import { useWorkspace } from "@/features/workspace/workspace-provider";

const identityFields: FieldSpec[] = [
  { name: "displayName", label: "Display name", required: true },
  {
    name: "environment",
    label: "Environment",
    type: "select",
    options: ["Production", "Development"],
    defaultValue: "Production",
  },
];

const identitySchema = buildFormSchema(identityFields);

function IdentityForm({
  dialog,
  onDone,
}: {
  dialog: string;
  onDone: () => void;
}) {
  const { notify } = useWorkspace();
  const defaults = buildFormDefaults(identityFields);
  const form = useForm<FormValues>({
    resolver: zodResolver(identitySchema),
    defaultValues: {
      ...defaults,
      displayName: dialog === "My Profile" ? "Alex Morgan" : "Main workspace",
    },
  });

  return (
    <form
      className="space-y-5"
      onSubmit={form.handleSubmit(() => {
        notify(`${dialog} changes saved locally`);
        onDone();
      })}
    >
      <FormField
        label="Display name"
        htmlFor="account-display-name"
        required
        error={form.formState.errors.displayName?.message}
      >
        <TextField
          id="account-display-name"
          {...form.register("displayName")}
          aria-invalid={!!form.formState.errors.displayName}
        />
      </FormField>
      <FormField
        label="Environment"
        htmlFor="account-environment"
        error={form.formState.errors.environment?.message}
      >
        <SelectField id="account-environment" {...form.register("environment")}>
          <option>Production</option>
          <option>Development</option>
        </SelectField>
      </FormField>
      <p className="text-sm text-subtle">
        This preview uses local browser data. No external services are
        connected.
      </p>
      <Button type="submit" variant="brand" size="app">
        Save changes
      </Button>
    </form>
  );
}

type PasswordValues = z.infer<typeof passwordFormSchema>;

function PasswordForm({ onDone }: { onDone: () => void }) {
  const { notify } = useWorkspace();
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const fields = [
    { name: "currentPassword", label: "Current password" },
    { name: "newPassword", label: "New password" },
    { name: "confirmPassword", label: "Confirm new password" },
  ] as const;

  return (
    <form
      className="space-y-5"
      onSubmit={form.handleSubmit(() => {
        notify("Change Password changes saved locally");
        onDone();
      })}
    >
      <p className="text-sm text-subtle">
        Prototype validation only. No account credentials are changed.
      </p>
      {fields.map((field) => (
        <FormField
          key={field.name}
          label={field.label}
          htmlFor={`account-${field.name}`}
          required
          error={form.formState.errors[field.name]?.message}
        >
          <TextField
            id={`account-${field.name}`}
            type="password"
            placeholder={
              field.name === "currentPassword"
                ? "Your current password"
                : "At least 12 characters"
            }
            {...form.register(field.name)}
          />
        </FormField>
      ))}
      <Button type="submit" variant="brand" size="app">
        Save changes
      </Button>
    </form>
  );
}

export function AccountDialog({
  dialog,
  onOpenChange,
}: {
  dialog: string;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Modal
      title={dialog}
      open={dialog !== ""}
      onOpenChange={onOpenChange}
      key={dialog}
    >
      {dialog === "Change Password" ? (
        <PasswordForm onDone={() => onOpenChange(false)} />
      ) : (
        <IdentityForm dialog={dialog} onDone={() => onOpenChange(false)} />
      )}
    </Modal>
  );
}
