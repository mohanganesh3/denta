import { LoginClient } from "./LoginClient";

export default function LoginPage() {
  return (
    <main className="auth-shell">
      <section className="auth-panel" aria-labelledby="login-title">
        <a className="auth-brand" href="/">
          Denta
        </a>
        <div>
          <h1 id="login-title" className="auth-title">
            Sign in to your practice
          </h1>
        </div>
        <LoginClient />
        <a className="auth-footnote" href="/login">
          Forgot password?
        </a>
      </section>
    </main>
  );
}
