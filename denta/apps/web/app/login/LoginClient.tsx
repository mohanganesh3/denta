"use client";

import { signIn } from "next-auth/react";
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
    const result = await signIn("denta-credentials", {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      redirect: false
    });
    setPending(false);
    if (result?.ok) {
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
        <input autoComplete="email" inputMode="email" name="email" required type="email" />
      </label>
      <label>
        Password
        <input autoComplete="current-password" name="password" required type="password" />
      </label>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending}>
        {pending ? "Checking access" : "Continue"}
      </button>
    </form>
  );
}
