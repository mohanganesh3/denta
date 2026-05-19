"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

export function LoginClient() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", {
      body: JSON.stringify({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? "")
      }),
      cache: "no-store",
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    setPending(false);
    if (response.ok) {
      router.replace("/dashboard");
      router.refresh();
      return;
    }
    setError("Those credentials did not match an active tenant user.");
  }

  return (
    <form
      className="auth-form"
      method="post"
      action="/api/auth/login"
      data-testid="login-form"
      data-auth-provider="authjs-v5"
      onSubmit={submit}
    >
      <label>
        Email
        <input
          autoComplete="email"
          inputMode="email"
          name="email"
          required
          suppressHydrationWarning
          type="email"
        />
      </label>
      <label>
        Password
        <input
          autoComplete="current-password"
          name="password"
          required
          suppressHydrationWarning
          type="password"
        />
      </label>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} suppressHydrationWarning>
        {pending ? "Checking access" : "Continue"}
      </button>
    </form>
  );
}
