"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form";
import { TextField } from "@/components/ui/text-field";
import { authClient } from "@/lib/auth-client";

/** Only same-site relative paths, so `?next=` can't bounce users to another site. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/dashboard";
}

function explain(error: { status?: number; code?: string; message?: string } | null): string {
  if (!error) return "Something went wrong. Please try again.";
  if (error.status === 429) return "Too many attempts. Wait a minute, then try again.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match. Check both and try again.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Sign in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 8 characters for the password.";
    default:
      return error.message ?? "Something went wrong. Please try again.";
  }
}

/**
 * Sign-in / sign-up through the HTTP auth endpoint, where rate limits apply.
 * On success the router refreshes so server components see the new session.
 */
export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const isSignUp = mode === "sign-up";

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    const name = String(fd.get("name") ?? "").trim();
    setError(undefined);
    start(async () => {
      const result = isSignUp
        ? await authClient.signUp.email({ email, password, name })
        : await authClient.signIn.email({ email, password });
      if (result.error) {
        setError(explain(result.error));
        return;
      }
      router.replace(next);
      router.refresh();
    });
  }

  const other = isSignUp ? "/sign-in" : "/sign-up";
  const otherHref = params.get("next") ? `${other}?next=${encodeURIComponent(next)}` : other;

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate={false}>
      <div>
        <h1 className="font-display-tight text-[2rem]">{isSignUp ? "Create your account" : "Sign in"}</h1>
        <p className="mt-1.5 text-tone-4">
          {isSignUp ? "For restaurant owners and staff. Guests never need an account." : "Welcome back."}
        </p>
      </div>
      {isSignUp ? <TextField name="name" label="Your name" autoComplete="name" required maxLength={60} /> : null}
      <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required />
      <TextField
        name="password"
        label="Password"
        type="password"
        autoComplete={isSignUp ? "new-password" : "current-password"}
        minLength={8}
        maxLength={128}
        required
        hint={isSignUp ? "At least 8 characters." : undefined}
      />
      <FormMessage message={error} />
      <Button type="submit" variant="spot" size="lg" loading={pending}>
        {pending ? (isSignUp ? "Creating account…" : "Signing in…") : isSignUp ? "Create account" : "Sign in"}
      </Button>
      <p className="text-sm text-tone-4">
        {isSignUp ? "Already have an account? " : "New to Restro? "}
        <Link href={otherHref} className="font-semibold text-key underline">
          {isSignUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
