"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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

const copy: Record<Mode, { title: string; description: string; action: string }> =
  {
    "Sign in": {
      title: "Sign in",
      description: "Your content, beautifully connected. Local prototype only.",
      action: "Sign in to workspace",
    },
    "Forgot password": {
      title: "Forgot password",
      description:
        "Enter the email address for your workspace. No email is sent from this prototype.",
      action: "Continue",
    },
    "Reset password": {
      title: "Reset password",
      description:
        "Choose a new password for your workspace. Nothing is stored by this prototype.",
      action: "Continue",
    },
  };

export function SignInView() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("Sign in");
  const [notice, setNotice] = useState("");
  const [signedIn, setSignedIn] = useState(false);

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
    defaultValues: { password: "", confirmPassword: "" },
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
            onSubmit={signIn.handleSubmit(() => router.push("/"))}
          >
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
                placeholder="At least 8 characters"
                autoComplete="current-password"
                {...signIn.register("password")}
              />
            </FormField>
            <Button type="submit" variant="brand" size="app" className="w-full">
              {copy[mode].action}
            </Button>
          </form>
        )}

        {mode === "Forgot password" && (
          <form
            className="space-y-5"
            onSubmit={forgot.handleSubmit(() => finish("Reset instructions validated locally. Sign in to continue."))}
          >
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
            <Button type="submit" variant="brand" size="app" className="w-full">
              {copy[mode].action}
            </Button>
          </form>
        )}

        {mode === "Reset password" && (
          <form
            className="space-y-5"
            onSubmit={reset.handleSubmit(() => finish("Password form validated. No credentials were changed."))}
          >
            <FormField
              label="New password"
              htmlFor="reset-password"
              required
              error={reset.formState.errors.password?.message}
            >
              <TextField
                id="reset-password"
                type="password"
                placeholder="At least 8 characters"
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
                placeholder="At least 8 characters"
                autoComplete="new-password"
                {...reset.register("confirmPassword")}
              />
            </FormField>
            <Button type="submit" variant="brand" size="app" className="w-full">
              {copy[mode].action}
            </Button>
          </form>
        )}

        <button
          type="button"
          className="mt-5 min-h-11 text-sm text-violet-700 dark:text-violet-300"
          onClick={() =>
            setMode(mode === "Sign in" ? "Forgot password" : mode === "Forgot password" ? "Reset password" : "Sign in")
          }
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
