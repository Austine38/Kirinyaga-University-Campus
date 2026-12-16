import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth/client";
import { expectedCampusSignupEmail, signupEmailFormatLabel } from "@/lib/campus/signup-format";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"student" | "lecturer" | "registry" | "administrator">("student");
  const [presetId, setPresetId] = useState("");
  const [recovering, setRecovering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!recovering && password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (mode === "signup" && name.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }

    setBusy(true);
    try {
      if (recovering) {
        const result = await authClient.requestPasswordReset({ email: normalizedEmail, redirectTo: `${window.location.origin}/reset-password` });
        if (result.error) throw new Error(result.error.message ?? "Could not request account recovery.");
        setRecovering(false);
        setNotice("If the account exists, a recovery link has been sent to its institutional inbox.");
        return;
      }
      if (mode === "signup") {
        const signupEmail = role === "administrator" ? "austine.admin@kyu.ac.ke" : expectedCampusSignupEmail(role, name, presetId);
        if (!signupEmail || (role !== "administrator" && !presetId.trim())) throw new Error("Enter the preset ID shown in the campus directory.");
        const result = await authClient.signUp.email({
          name: name.trim(),
          email: signupEmail,
          password,
          role,
          presetId,
          callbackURL: "/",
        } as Parameters<typeof authClient.signUp.email>[0]);
        if (result.error) throw new Error(result.error.message ?? "Could not create account.");
      } else {
        const result = await authClient.signIn.email({
          email: normalizedEmail,
          password,
          callbackURL: "/",
        });
        if (result.error) throw new Error(result.error.message ?? "Could not sign in.");
      }
      window.location.href = "/";
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4 py-8">
      <section className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
        <div className="bg-brand-blue p-6 text-white">
          <div className="mb-5 grid size-11 place-items-center rounded-lg bg-brand-green font-bold text-white">
            KU
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-white/75">
            Official campus portal
          </p>
          <h1 className="mt-2 font-display text-3xl leading-tight text-white">
            {recovering ? "Recover your account" : mode === "signin" ? "Welcome back" : "Join the campus portal"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/80">
            Use your institutional account to access authorised campus information.
          </p>
          {mode === "signup" ? (
            <p className="mt-3 text-sm leading-relaxed text-white/80">
              Sign-up details must match a person preset by the campus administrator. The
              administrator account uses AUSTINE and austine.admin@kyu.ac.ke.
            </p>
          ) : null}
        </div>
        <div className="h-1 bg-brand-green" />
        <div className="p-6">
          <p className="mb-4 text-sm font-medium text-brand-blue">Kirinyaga University</p>
          <div
            className="grid grid-cols-2 rounded-lg bg-brand-blue-soft p-1"
            role="group"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              className={`min-h-11 rounded-sm text-sm font-medium ${mode === "signin" ? "bg-surface text-brand-blue shadow-sm" : "text-muted"}`}
              aria-pressed={mode === "signin"}
              onClick={() => {
                setMode("signin");
                setRecovering(false);
                setError(null);
                setNotice(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={`min-h-11 rounded-sm text-sm font-medium ${mode === "signup" ? "bg-surface text-brand-blue shadow-sm" : "text-muted"}`}
              aria-pressed={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setRecovering(false);
                setError(null);
                setNotice(null);
              }}
            >
              Sign up
            </button>
          </div>

          <form className="mt-5 space-y-3" onSubmit={(event) => void submit(event)}>
            {mode === "signup" && !recovering ? (
              <label className="block text-sm font-medium">
                Full name
                <input
                  className="field mt-1"
                  value={name}
                  autoComplete="name"
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
            ) : null}
            {mode === "signup" && !recovering ? (
              <>
                <label className="block text-sm font-medium">
                  Campus role
                  <select className="field mt-1" value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
                    <option value="student">Student</option>
                    <option value="lecturer">Lecturer</option>
                    <option value="registry">Registry</option>
                    <option value="administrator">Administrator</option>
                  </select>
                </label>
                {role !== "administrator" ? (
                  <label className="block text-sm font-medium">
                    Preset ID
                    <input className="field mt-1" value={presetId} onChange={(event) => setPresetId(event.target.value)} autoComplete="off" />
                    <span className="mt-1 block text-xs font-normal text-muted">Enter the ID from your campus directory. Format: {signupEmailFormatLabel(role)}.</span>
                  </label>
                ) : null}
                <p className="rounded-lg bg-brand-blue-soft p-3 text-sm text-brand-blue">
                  Account email: <strong>{role === "administrator" ? "austine.admin@kyu.ac.ke" : expectedCampusSignupEmail(role, name, presetId) ?? "surname.ID@institutional-domain"}</strong>
                </p>
              </>
            ) : null}
            {mode === "signin" ? (
              <label className="block text-sm font-medium">
                Institutional email
                <input className="field mt-1" type="email" value={email} placeholder="name@kyu.ac.ke" autoComplete="email" onChange={(event) => setEmail(event.target.value)} />
              </label>
            ) : null}
            {!recovering ? <label className="block text-sm font-medium">
              Password
              <input
                className="field mt-1"
                type="password"
                value={password}
                minLength={8}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label> : null}
            {error ? (
              <p className="text-sm text-danger" role="alert">
                {error}
              </p>
            ) : null}
            {notice ? <p className="rounded-lg bg-brand-blue-soft p-3 text-sm text-brand-blue" role="status">{notice}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 w-full rounded-sm bg-brand-green px-4 text-sm font-medium text-white disabled:opacity-60"
            >
              {busy
                ? "Please wait…"
                : recovering ? "Send recovery link" : mode === "signin"
                  ? "Sign in"
                  : "Create institutional account"}
            </button>
            {mode === "signin" ? (
              <button type="button" className="min-h-11 w-full text-sm font-medium text-brand-blue underline-offset-4 hover:underline" onClick={() => { setRecovering(!recovering); setError(null); }}>
                {recovering ? "Back to sign in" : "Forgot password?"}
              </button>
            ) : null}
          </form>
        </div>
      </section>
    </main>
  );
}
