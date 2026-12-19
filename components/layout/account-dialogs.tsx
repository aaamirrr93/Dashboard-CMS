"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { changePasswordRequest } from "@/lib/api/auth";
import { authErrorMessage } from "@/lib/auth-store";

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
  const { notify, mode, sessionUser } = useWorkspace();
  const http = mode === "http";
  const defaults = buildFormDefaults(identityFields);
  const form = useForm<FormValues>({
    resolver: zodResolver(identitySchema),
    defaultValues: {
      ...defaults,
      displayName:
        dialog === "My Profile"
          ? (sessionUser?.name ?? "Alex Morgan")
          : (sessionUser?.name ?? "Main workspace"),
    },
  });

  if (http) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-line bg-canvas p-4 text-sm">
          <p className="font-medium">{sessionUser?.name ?? "Unknown user"}</p>
          <p className="mt-1 text-subtle">
            {sessionUser?.email ?? "No email address"}
          </p>
        </div>
        <p className="text-sm text-subtle">
          This backend does not expose a self-service profile update. An
          administrator can change your name or email on the Users screen.
        </p>
        <Button type="button" variant="app" size="app" onClick={onDone}>
          Close
        </Button>
      </div>
    );
  }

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
  const { notify, mode, signOut } = useWorkspace();
  const router = useRouter();
  const http = mode === "http";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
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
      onSubmit={form.handleSubmit(async (values) => {
        if (!http) {
          notify("Change Password changes saved locally");
          onDone();
          return;
        }
        setBusy(true);
        setError("");
        try {
          await changePasswordRequest({
            currentPassword: values.currentPassword,
            newPassword: values.newPassword,
          });
          notify("Password changed. Sign in with your new password.");
          await signOut();
          onDone();
          router.replace("/sign-in");
        } catch (submitError) {
          setError(authErrorMessage(submitError));
        } finally {
          setBusy(false);
        }
      })}
    >
      <p className="text-sm text-subtle">
        {http
          ? "Choose a new password. All active sessions end after the change."
          : "Prototype validation only. No account credentials are changed."}
      </p>
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
        >
          {error}
        </div>
      )}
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
      <Button type="submit" variant="brand" size="app" disabled={busy}>
        {busy ? "Saving..." : "Save changes"}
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
