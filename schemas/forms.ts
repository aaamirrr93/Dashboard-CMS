import { z } from "zod";
import {
  schemaApiMessage,
} from "@/lib/content/schema-payload";

export type FieldSpec = {
  name: string;
  label: string;
  type?:
    | "text"
    | "email"
    | "url"
    | "password"
    | "number"
    | "date"
    | "datetime-local"
    | "color"
    | "textarea"
    | "select";
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: string[];
  defaultValue?: string;
  rows?: number;
  minLength?: number;
  readOnly?: boolean;
};

/** Builds a Zod object schema from a declarative field list. */
export function buildFormSchema(fields: FieldSpec[]) {
  const shape: Record<string, z.ZodString> = {};

  for (const field of fields) {
    let value = z.string();
    if (field.required) {
      value = value.trim().min(1, `${field.label} is required`);
    }
    if (field.type === "email") {
      value = value.email("Enter a valid email address");
    }
    if (field.type === "url") {
      value = value.url("Enter a valid URL, including https://");
    }
    if (field.type === "password" && field.minLength) {
      value = value.min(
        field.minLength,
        `Use at least ${field.minLength} characters`,
      );
    }
    shape[field.name] = value;
  }

  return z.object(shape);
}

export function buildFormDefaults(fields: FieldSpec[]) {
  return fields.reduce<Record<string, string>>((values, field) => {
    values[field.name] = field.defaultValue ?? "";
    return values;
  }, {});
}

/** The backend requires at least 12 characters for new passwords. */
export const MIN_PASSWORD_LENGTH = 12;

export const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Use at least ${MIN_PASSWORD_LENGTH} characters`,
      ),
    confirmPassword: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Use at least ${MIN_PASSWORD_LENGTH} characters`,
      ),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const signInSchema = z.object({
  email: z.string().trim().min(1, "Email address is required").email("Enter a valid email address"),
  /** The backend checks the password itself; the form only requires a value. */
  password: z.string().min(1, "Password is required"),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, "Reset token is required"),
    password: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Use at least ${MIN_PASSWORD_LENGTH} characters`,
      ),
    confirmPassword: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Use at least ${MIN_PASSWORD_LENGTH} characters`,
      ),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, "Email address is required").email("Enter a valid email address"),
});

export const contentTypeSchema = z.object({
  name: z.string().trim().min(1, "Display name is required"),
  api: z
    .string()
    .trim()
    .min(1, "API identifier is required")
    .superRefine((value, context) => {
      const message = schemaApiMessage(value);
      if (message) context.addIssue({ code: "custom", message });
    }),
  description: z.string(),
});

export const fieldDefinitionSchema = z.object({
  name: z.string().trim().min(1, "Display name is required"),
  help: z.string(),
});

export type FormValues = Record<string, string>;
