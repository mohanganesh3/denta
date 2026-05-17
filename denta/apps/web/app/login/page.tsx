export default function LoginPage() {
  return (
    <main className="auth-shell">
      <section className="auth-panel" aria-labelledby="login-title">
        <a className="auth-brand" href="/">
          Denta
        </a>
        <div>
          <p className="eyebrow">Workspace access</p>
          <h1 id="login-title" className="auth-title">
            Sign in to your practice
          </h1>
        </div>
        <form className="auth-form" method="post" action="/api/auth/login" data-testid="login-form">
          <label>
            Email
            <input
              autoComplete="email"
              inputMode="email"
              name="email"
              required
              type="email"
            />
          </label>
          <label>
            Password
            <input autoComplete="current-password" name="password" required type="password" />
          </label>
          <button type="submit">Continue</button>
        </form>
        <p className="auth-footnote">
          Access is scoped by tenant and role. Claim posting opens an approval card before any
          ledger-affecting action.
        </p>
      </section>
    </main>
  );
}
