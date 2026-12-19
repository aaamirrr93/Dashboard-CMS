"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isHttpBackend } from "@/lib/backend-mode";
import { signInSession } from "@/lib/auth-store";
import {
  forgotPasswordRequest,
  resetPasswordRequest,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Logo } from "@/components/shared/logo";
import { FormField, TextField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
} from "@/schemas/forms";

type Mode = "Sign in" | "Forgot password" | "Reset password";
type SignInValues = z.infer<typeof signInSchema>;
type ForgotValues = z.infer<typeof forgotPasswordSchema>;
type ResetValues = z.infer<typeof resetPasswordSchema>;

function signInMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return error instanceof Error && error.message
      ? error.message
      : "Sign in failed. Try again.";
  }
  if (error.code === "INVALID_CREDENTIALS") {
    return "Invalid email or password.";
  }
  if (error.code === "ACCOUNT_TEMPORARILY_LOCKED") {
    return error.message;
  }
  return error.report;
}

const copy: Record<Mode, { title: string; description: string; action: string }> =
  {
    "Sign in": {
      title: "Sign in",
      description: isHttpBackend()
        ? "Sign in to your workspace to manage content."
        : "Your content, beautifully connected. Local prototype only.",
      action: "Sign in to workspace",
    },
    "Forgot password": {
      title: "Forgot password",
      description: isHttpBackend()
        ? "Enter the email address for your account. No email is sent in this version."
        : "Enter the email address for your workspace. No email is sent from this prototype.",
      action: "Continue",
    },
    "Reset password": {
      title: "Reset password",
      description: isHttpBackend()
        ? "Enter your single-use reset token and choose a new password."
        : "Choose a new password for your workspace. Nothing is stored by this prototype.",
      action: "Continue",
    },
  };

export function SignInView() {
  const router = useRouter();
  const http = isHttpBackend();
  const [mode, setMode] = useState<Mode>("Sign in");
  const [notice, setNotice] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const signIn = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  const forgot = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });
  const reset = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: "", password: "", confirmPassword: "" },
  });

  function finish(message: string) {
    setNotice(message);
    setMode("Sign in");
    setSignedIn(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6 font-sans text-ink">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-9 shadow-xl shadow-slate-200/40 dark:shadow-black/30">
        <Link
          href="/"
          className="mb-10 flex items-center gap-3 text-2xl font-bold"
        >
          <Logo />
          forma
          <span className="text-sm font-normal text-subtle">CMS</span>
        </Link>

        <h1 className="text-2xl font-semibold">{copy[mode].title}</h1>
        <p className="mt-2 mb-7 text-sm text-subtle">{copy[mode].description}</p>

        {signedIn && notice && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          >
            {notice}
          </div>
        )}

        {mode === "Sign in" && (
          <form
            className="space-y-5"
            onSubmit={signIn.handleSubmit(async (values) => {
              if (!http) {
                router.push("/");
                return;
              }
              setBusy(true);
              setError("");
              try {
                await signInSession({
                  email: values.email,
                  password: values.password,
                });
                router.replace("/");
              } catch (submitError) {
                setError(signInMessage(submitError));
              } finally {
                setBusy(false);
              }
            })}
          >
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
              >
                {error}
              </div>
            )}
            <FormField
              label="Email address"
              htmlFor="signin-email"
              required
              error={signIn.formState.errors.email?.message}
            >
              <TextField
                id="signin-email"
                type="email"
                placeholder="alex@company.com"
                autoComplete="email"
                {...signIn.register("email")}
              />
            </FormField>
            <FormField
              label="Password"
              htmlFor="signin-password"
              required
              error={signIn.formState.errors.password?.message}
            >
              <TextField
                id="signin-password"
                type="password"
                placeholder="Your password"
                autoComplete="current-password"
                {...signIn.register("password")}
              />
            </FormField>
            <Button
              type="submit"
              variant="brand"
              size="app"
              className="w-full"
              disabled={busy}
            >
              {busy ? "Signing in…" : copy[mode].action}
            </Button>
          </form>
        )}

        {mode === "Forgot password" && (
          <form
            className="space-y-5"
            onSubmit={forgot.handleSubmit(async (values) => {
              if (!http) {
                finish("Reset instructions validated locally. Sign in to continue.");
                return;
              }
              setBusy(true);
              setError("");
              try {
                await forgotPasswordRequest(values.email);
                finish(
                  "Request received. No email is sent in this version; an administrator can issue a reset token.",
                );
              } catch (submitError) {
                setError(signInMessage(submitError));
              } finally {
                setBusy(false);
              }
            })}
          >
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
              >
                {error}
              </div>
            )}
            <FormField
              label="Email address"
              htmlFor="forgot-email"
              required
              error={forgot.formState.errors.email?.message}
            >
              <TextField
                id="forgot-email"
                type="email"
                placeholder="alex@company.com"
                autoComplete="email"
                {...forgot.register("email")}
              />
            </FormField>
            <Button
              type="submit"
              variant="brand"
              size="app"
              className="w-full"
              disabled={busy}
            >
              {busy ? "Working..." : copy[mode].action}
            </Button>
          </form>
        )}

        {mode === "Reset password" && (
          <form
            className="space-y-5"
            onSubmit={reset.handleSubmit(async (values) => {
              if (!http) {
                finish("Password form validated. No credentials were changed.");
                return;
              }
              setBusy(true);
              setError("");
              try {
                await resetPasswordRequest({
                  token: values.token,
                  password: values.password,
                });
                finish("Password updated. Sign in with your new password.");
              } catch (submitError) {
                setError(signInMessage(submitError));
              } finally {
                setBusy(false);
              }
            })}
          >
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
              >
                {error}
              </div>
            )}
            <FormField
              label="Reset token"
              htmlFor="reset-token"
              required
              error={reset.formState.errors.token?.message}
            >
              <TextField
                id="reset-token"
                type="text"
                placeholder="Paste the reset token"
                autoComplete="off"
                {...reset.register("token")}
              />
            </FormField>
            <FormField
              label="New password"
              htmlFor="reset-password"
              required
              error={reset.formState.errors.password?.message}
            >
              <TextField
                id="reset-password"
                type="password"
                placeholder="At least 12 characters"
                autoComplete="new-password"
                {...reset.register("password")}
              />
            </FormField>
            <FormField
              label="Confirm password"
              htmlFor="reset-confirm"
              required
              error={reset.formState.errors.confirmPassword?.message}
            >
              <TextField
                id="reset-confirm"
                type="password"
                placeholder="At least 12 characters"
                autoComplete="new-password"
                {...reset.register("confirmPassword")}
              />
            </FormField>
            <Button
              type="submit"
              variant="brand"
              size="app"
              className="w-full"
              disabled={busy}
            >
              {busy ? "Working..." : copy[mode].action}
            </Button>
          </form>
        )}

        <button
          type="button"
          className="mt-5 min-h-11 text-sm text-violet-700 dark:text-violet-300"
          onClick={() => {
            setError("");
            setNotice("");
            setSignedIn(false);
            setMode(
              mode === "Sign in"
                ? "Forgot password"
                : mode === "Forgot password"
                  ? "Reset password"
                  : "Sign in",
            );
          }}
        >
          {mode === "Sign in"
            ? "Forgot your password?"
            : mode === "Forgot password"
              ? "Try reset password"
              : "Back to sign in"}
        </button>
      </div>
    </div>
  );
}
