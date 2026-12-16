import { createFileRoute } from "@tanstack/react-router";
import { CampusApp } from "@/components/campus/app";
import { SignInGate } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const { isPending } = useCurrentUserState();
  if (isPending) {
    return (
      <main className="grid min-h-screen place-items-center bg-bg px-4">
        <section className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-panel" aria-live="polite">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-green">Kirinyaga University</p>
          <h1 className="mt-3 font-display text-2xl text-brand-blue">Checking your campus session</h1>
          <p className="mt-2 text-sm text-muted">Your account access is loading.</p>
        </section>
      </main>
    );
  }
  return (
    <SignInGate fallback={<SignInPrompt />}>
      <CampusApp />
    </SignInGate>
  );
}

function SignInPrompt() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4">
      <section className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
        <div className="bg-brand-blue p-6 text-white">
          <div className="mb-5 grid size-11 place-items-center rounded-lg bg-brand-green font-bold text-white">
            KU
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-white/75">
            Official campus portal
          </p>
          <h1 className="mt-2 font-display text-3xl leading-tight text-white">
            Institutional sign-in required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/80">
            Sign in to use attendance, academic records and campus systems.
          </p>
        </div>
        <div className="p-6">
          <p className="mb-4 text-sm font-medium text-brand-blue">Kirinyaga University</p>
          <a
            className="inline-flex min-h-11 items-center rounded-sm bg-brand-green px-4 text-sm font-medium text-white"
            href="/login"
          >
            Continue to sign in
          </a>
        </div>
      </section>
    </main>
  );
}
