import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Attendance } from "@/components/campus/attendance";
import { Accounts } from "@/components/campus/accounts";
import { DataManagement } from "@/components/campus/data-management";
import { Rooms } from "@/components/campus/rooms";
import { Week } from "@/components/campus/week";
import { DAYS, DAYS_SHORT, formatTime } from "@/lib/campus/model";
import { useCampus } from "@/lib/campus/store";
import { cn } from "@/lib/utils";
import { getCampusSnapshot } from "@/lib/campus/server";
import { UserButton } from "@/lib/auth/gates";
import { getNairobiClock } from "@/lib/campus/clock";

type Tab = "rooms" | "week" | "attendance" | "accounts" | "data";

export function CampusApp() {
  const day = useCampus((s) => s.day);
  const minute = useCampus((s) => s.minute);
  const playing = useCampus((s) => s.playing);
  const rate = useCampus((s) => s.rate);
  const role = useCampus((s) => s.role);
  const setDay = useCampus((s) => s.setDay);
  const setMinute = useCampus((s) => s.setMinute);
  const setPlaying = useCampus((s) => s.setPlaying);
  const cycleRate = useCampus((s) => s.cycleRate);
  const setRole = useCampus((s) => s.setRole);
  const advance = useCampus((s) => s.advance);
  const reset = useCampus((s) => s.reset);

  const [tab, setTab] = useState<Tab>("rooms");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [armReset, setArmReset] = useState(false);
  const [identityLabel, setIdentityLabel] = useState("Loading institutional identity");
  const [liveClock, setLiveClock] = useState(true);
  const [nairobiClock, setNairobiClock] = useState(() => getNairobiClock());

  useEffect(() => {
    let cancel = false;
    let timer = 0;
    let frac = 0;
    let last = 0;
    void Promise.resolve(useCampus.persist.rehydrate()).finally(() => {
      if (cancel) return;
      last = performance.now();
      const syncToNairobi = () => {
        const current = getNairobiClock();
        setNairobiClock(current);
        const state = useCampus.getState();
        if (state.day !== current.day) setDay(current.day);
        if (state.minute !== current.minute) setMinute(current.minute);
      };
      if (liveClock) syncToNairobi();
      timer = window.setInterval(() => {
        if (liveClock) {
          syncToNairobi();
          return;
        }
        const now = performance.now();
        const dt = Math.min(1, (now - last) / 1000);
        last = now;
        const state = useCampus.getState();
        if (!state.playing) return;
        frac += dt * state.rate;
        const whole = Math.floor(frac);
        if (whole < 1) return;
        frac -= whole;
        advance(whole);
      }, 200);
    });
    return () => {
      cancel = true;
      window.clearInterval(timer);
    };
  }, [advance, liveClock, setDay, setMinute]);

  useEffect(() => {
    void getCampusSnapshot()
      .then((snapshot) => {
        if (
          snapshot.role === "student" ||
          snapshot.role === "lecturer" ||
          snapshot.role === "registry" ||
          snapshot.role === "administrator"
        ) {
          setRole(snapshot.role);
        }
        if (snapshot.role === "student")
          setIdentityLabel(snapshot.student?.name ?? "Student account");
        else if (snapshot.role === "lecturer")
          setIdentityLabel(snapshot.lecturer?.name ?? "Lecturer account");
        else if (snapshot.role === "registry") setIdentityLabel("Registry");
        else setIdentityLabel("System administrator");
      })
      .catch(() => undefined);
  }, [setRole]);

  useEffect(() => {
    if (!armReset) return;
    const timer = window.setTimeout(() => setArmReset(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armReset]);

  function openAttendance(sessionId?: string) {
    if (sessionId) setFocusId(sessionId);
    setTab("attendance");
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-5 md:px-6 md:py-8">
      <header className="overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
        <div className="flex flex-col gap-5 bg-brand-blue px-5 py-5 text-white sm:flex-row sm:items-center sm:justify-between md:px-7 md:py-6">
          <div className="flex items-center gap-4">
            <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-green text-lg font-bold text-white shadow-sm">
              KU
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-white/75">
                Official campus portal
              </p>
              <h1 className="text-2xl leading-tight text-white md:text-3xl">
                Kirinyaga University
              </h1>
              <p className="mt-1 text-sm text-white/80">Smart campus operations</p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end sm:gap-5">
            <div className="text-left sm:text-right">
              <p className="text-sm text-white/80">
                {liveClock ? nairobiClock.dateLabel : DAYS[day]}
              </p>
              <p className="font-display text-4xl leading-none tabular-nums text-white">
                {liveClock ? nairobiClock.timeLabel : formatTime(minute)}
              </p>
              <p className="mt-1 text-xs font-medium text-white/70">
                {liveClock ? "EAT · NAIROBI" : "CAMPUS SIMULATION"}
              </p>
            </div>
            <span className="hidden h-12 w-px bg-white/20 sm:block" aria-hidden="true" />
            <div className="flex justify-start text-white sm:justify-end">
              <UserButton />
            </div>
          </div>
        </div>

        <div className="space-y-4 px-5 py-4 md:px-7">
          {liveClock ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-brand-blue" aria-live="off">
                Live local time · EAT (Nairobi, UTC+3)
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (day > 4) setDay(4);
                  setLiveClock(false);
                }}
              >
                Use simulation
              </Button>
            </div>
          ) : (
            <>
              <div>
                <label className="sr-only" htmlFor="campus-time">
                  Campus time
                </label>
                <input
                  id="campus-time"
                  className="clock-range"
                  type="range"
                  min={0}
                  max={24 * 60 - 1}
                  step={1}
                  value={Math.floor(minute)}
                  aria-label="Campus time"
                  onChange={(event) => setMinute(Number(event.target.value))}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="secondary" onClick={() => setPlaying(!playing)}>
                  {playing ? "Pause" : "Play"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={cycleRate}
                  aria-label="Playback speed"
                >
                  {rate}×
                </Button>
                <div className="flex flex-wrap gap-1" role="group" aria-label="Campus day">
                  {DAYS_SHORT.map((label, index) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={index === day}
                      className={cn(
                        "min-h-11 min-w-11 rounded-sm px-2 text-sm font-medium",
                        index === day ? "bg-brand-blue text-white" : "text-muted",
                      )}
                      onClick={() => setDay(index)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  variant={armReset ? "danger" : "ghost"}
                  onClick={() => {
                    if (!armReset) {
                      setArmReset(true);
                      return;
                    }
                    reset();
                    setArmReset(false);
                    setFocusId(null);
                  }}
                >
                  {armReset ? "Confirm reset" : "Reset"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setLiveClock(true)}>
                  Sync to Nairobi
                </Button>
              </div>
            </>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="rounded-lg border border-brand-blue/15 bg-brand-blue-soft px-3 py-2 text-sm font-medium text-brand-blue">
              {role === "administrator"
                ? "Administrator"
                : `${role.charAt(0).toUpperCase()}${role.slice(1)}`}{" "}
              · {identityLabel}
            </p>
            {role === "registry" ? (
              <p className="text-sm text-muted">Moves classes and corrects marks.</p>
            ) : null}
          </div>

          <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="Sections">
            {(
              [
                ["rooms", "Rooms"],
                ["week", "Week"],
                ["attendance", "Attendance"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                className={cn(
                  "-mb-px min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-medium",
                  tab === id
                    ? "border-brand-green text-brand-blue"
                    : "border-transparent text-muted",
                )}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
            {role === "administrator" ? (
              <button
                type="button"
                aria-current={tab === "accounts" ? "page" : undefined}
                className={cn(
                  "-mb-px min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-medium",
                  tab === "accounts"
                    ? "border-brand-green text-brand-blue"
                    : "border-transparent text-muted",
                )}
                onClick={() => setTab("accounts")}
              >
                Accounts
              </button>
            ) : null}
            {role === "registry" || role === "administrator" ? (
              <button
                type="button"
                aria-current={tab === "data" ? "page" : undefined}
                className={cn(
                  "-mb-px min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-medium",
                  tab === "data"
                    ? "border-brand-green text-brand-blue"
                    : "border-transparent text-muted",
                )}
                onClick={() => setTab("data")}
              >
                Campus data
              </button>
            ) : null}
          </nav>
        </div>
      </header>

      <main className="py-6">
        {tab === "rooms" ? <Rooms onOpenAttendance={openAttendance} /> : null}
        {tab === "week" ? <Week /> : null}
        {tab === "attendance" ? <Attendance focusId={focusId} /> : null}
        {tab === "accounts" && role === "administrator" ? <Accounts /> : null}
        {tab === "data" && (role === "administrator" || role === "registry") ? (
          <DataManagement />
        ) : null}
      </main>
      <p className="pb-6 text-xs text-muted">
        Institutional records are stored by the campus system. The live clock follows
        Africa/Nairobi; simulation time is adjustable.
      </p>
    </div>
  );
}
