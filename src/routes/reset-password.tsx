import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth/client";

export const Route = createFileRoute("/reset-password")({ component: ResetPassword });

function ResetPassword() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") ?? "");
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 8) return setError("Choose a password with at least 8 characters.");
    if (password !== confirm) return setError("The passwords do not match.");
    if (!token) return setError("This recovery link is missing its token or has expired.");
    setBusy(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      if (result.error) throw new Error(result.error.message ?? "This recovery link could not be used.");
      setNotice("Your password has been changed. You can now sign in with the new password.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Password recovery failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4 py-8">
      <section className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-panel">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-green">Kirinyaga University</p>
        <h1 className="mt-2 font-display text-3xl text-brand-blue">Set a new password</h1>
        <p className="mt-2 text-sm text-muted">Choose a new password for your institutional account.</p>
        {notice ? <p className="mt-5 rounded-lg bg-brand-blue-soft p-3 text-sm text-brand-blue" role="status">{notice}</p> : (
          <form className="mt-5 space-y-3" onSubmit={(event) => void submit(event)}>
            <label className="block text-sm font-medium">New password
              <input className="field mt-1" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label className="block text-sm font-medium">Confirm password
              <input className="field mt-1" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
            </label>
            {error ? <p className="text-sm text-danger" role="alert">{error}</p> : null}
            <button className="min-h-11 w-full rounded-sm bg-brand-green px-4 text-sm font-medium text-white disabled:opacity-60" disabled={busy}>
              {busy ? "Updating password…" : "Update password"}
            </button>
          </form>
        )}
        <a className="mt-5 inline-block text-sm font-medium text-brand-blue underline-offset-4 hover:underline" href="/login">Return to sign in</a>
      </section>
    </main>
  );
}
