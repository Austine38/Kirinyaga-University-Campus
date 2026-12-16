import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  COHORTS,
  DAYS,
  DAYS_SHORT,
  DAY_END,
  DAY_START,
  ROOMS,
  cohortById,
  courseById,
  formatRange,
  formatTime,
  headcount,
  isMine,
  lecturerById,
  previewMove,
  roomById,
  studentsIn,
  type Role,
  type Session,
} from "@/lib/campus/model";
import { useCampus } from "@/lib/campus/store";
import { cn } from "@/lib/utils";

type Filter = "mine" | "all" | "cs2" | "ds1" | "me3" | "da1";

export function Week() {
  const role = useCampus((s) => s.role);
  const day = useCampus((s) => s.day);
  const minute = useCampus((s) => s.minute);
  const studentId = useCampus((s) => s.studentId);
  const lecturerId = useCampus((s) => s.lecturerId);
  const sessions = useCampus((s) => s.sessions);
  const attendance = useCampus((s) => s.attendance);
  const moveSession = useCampus((s) => s.moveSession);
  const [filter, setFilter] = useState<Filter | null>(null);
  const [editing, setEditing] = useState<Session | null>(null);
  const effective: Filter = filter ?? (role === "registry" ? "all" : "mine");

  const visible = sessions.filter((session) =>
    matches(session, effective, role, studentId, lecturerId),
  );
  const nowOffset = Math.floor(minute) - DAY_START;
  const showNow = day < 5 && nowOffset >= 0 && nowOffset <= DAY_END - DAY_START;

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-green">
          Academic timetable
        </p>
        <h2 className="text-2xl leading-tight text-brand-blue">Week</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Five teaching days. Registry can move a class when the room, lecturer, and cohort are
          free.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter the week">
        <FilterButton current={effective} id="mine" label="Mine" onSelect={setFilter} />
        <FilterButton current={effective} id="all" label="All" onSelect={setFilter} />
        {COHORTS.map((cohort) => (
          <FilterButton
            key={cohort.id}
            current={effective}
            id={cohort.id as Filter}
            label={cohort.label}
            onSelect={setFilter}
          />
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <div className="relative">
          <div className="week-grid">
            <div />
            {DAYS_SHORT.slice(0, 5).map((label, index) => (
              <div
                key={label}
                className={cn(
                  "flex items-end px-2 pb-2 text-sm font-medium",
                  index === day ? "text-brand-blue" : "text-muted",
                )}
              >
                {label}
              </div>
            ))}
            {day < 5 ? (
              <div
                className="pointer-events-none bg-brand-blue-soft opacity-70"
                style={{ gridColumn: day + 2, gridRow: "2 / span 20" }}
              />
            ) : null}
            {Array.from({ length: 11 }, (_, hour) => (
              <div
                key={hour}
                className="pointer-events-none border-t border-line"
                style={{ gridColumn: "1 / -1", gridRow: 2 + hour * 2 }}
              />
            ))}
            {Array.from({ length: 10 }, (_, hour) => (
              <div
                key={hour}
                className="pr-2 text-right text-xs text-muted tabular-nums"
                style={{ gridColumn: 1, gridRow: 2 + hour * 2 }}
              >
                {formatTime(DAY_START + hour * 60)}
              </div>
            ))}
            {visible.map((session) => {
              const course = courseById[session.courseId];
              const room = roomById[session.roomId];
              const slot = (session.start - DAY_START) / 30;
              const span = (session.end - session.start) / 30;
              const mine = role !== "registry" && isMine(session, role, studentId, lecturerId);
              const present =
                session.day === day && minute >= session.start && minute < session.end
                  ? headcount(session.id, day, attendance)
                  : null;
              return (
                <button
                  key={session.id}
                  type="button"
                  className={cn(
                    "relative z-10 m-1 overflow-hidden rounded-sm border px-2 py-1 text-left transition-colors duration-150 hover:border-brand-blue",
                    mine ? "border-brand-green bg-pine-soft" : "border-line bg-elevated",
                  )}
                  style={{ gridColumn: session.day + 2, gridRow: `${2 + slot} / span ${span}` }}
                  onClick={() => setEditing(session)}
                >
                  <span className="block truncate text-xs font-medium">{course?.code}</span>
                  <span className="block truncate text-xs">{course?.title}</span>
                  <span className="block truncate text-xs text-muted">
                    {room?.code}
                    {present !== null ? ` · ${present} in` : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {showNow ? (
            <div
              className="now-line"
              style={{ top: `calc(2.25rem + ${(nowOffset / 30) * 2.5}rem)` }}
            />
          ) : null}
        </div>
      </div>

      {editing ? (
        <SessionDialog
          session={editing}
          role={role}
          sessions={sessions}
          day={day}
          minute={minute}
          attendanceCount={headcount(editing.id, editing.day, attendance)}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          onSave={(next) => {
            const result = moveSession(editing.id, next);
            if (result.ok) setEditing(null);
            return result;
          }}
        />
      ) : null}
    </div>
  );
}

function matches(
  session: Session,
  filter: Filter,
  role: Role,
  studentId: string,
  lecturerId: string,
) {
  if (filter === "all") return true;
  if (filter === "mine") return isMine(session, role, studentId, lecturerId);
  return courseById[session.courseId]?.cohortId === filter;
}

function FilterButton({
  current,
  id,
  label,
  onSelect,
}: {
  current: Filter;
  id: Filter;
  label: string;
  onSelect: (id: Filter) => void;
}) {
  const active = current === id;
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "min-h-11 rounded-sm px-3 text-sm font-medium",
        active ? "bg-brand-blue text-white" : "border border-line bg-surface text-muted",
      )}
      onClick={() => onSelect(id)}
    >
      {label}
    </button>
  );
}

function SessionDialog({
  session,
  role,
  sessions,
  day,
  minute,
  attendanceCount,
  onOpenChange,
  onSave,
}: {
  session: Session;
  role: Role;
  sessions: Session[];
  day: number;
  minute: number;
  attendanceCount: number;
  onOpenChange: (open: boolean) => void;
  onSave: (next: {
    day: number;
    start: number;
    roomId: string;
  }) => { ok: true } | { ok: false; reason: string };
}) {
  const course = courseById[session.courseId];
  const lecturer = course ? lecturerById[course.lecturerId] : null;
  const cohort = course ? cohortById[course.cohortId] : null;
  const duration = session.end - session.start;
  const [draftDay, setDraftDay] = useState(session.day);
  const [draftStart, setDraftStart] = useState(session.start);
  const [draftRoom, setDraftRoom] = useState(session.roomId);
  const preview = useMemo(
    () =>
      previewMove(sessions, session.id, { day: draftDay, start: draftStart, roomId: draftRoom }),
    [sessions, session.id, draftDay, draftStart, draftRoom],
  );
  const starts = useMemo(() => {
    const options: number[] = [];
    for (let t = DAY_START; t + duration <= DAY_END; t += 30) options.push(t);
    return options;
  }, [duration]);
  const unchanged =
    draftDay === session.day && draftStart === session.start && draftRoom === session.roomId;
  const meetingToday = session.day === day;
  const enrolled = course ? studentsIn(course.cohortId).length : 0;

  return (
    <Modal
      open
      onOpenChange={onOpenChange}
      title={course?.title ?? "Class"}
      description={`${course?.code ?? ""} · ${lecturer?.name ?? ""} · ${cohort?.label ?? ""}`}
    >
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted">When</dt>
          <dd className="mt-1">
            {DAYS[session.day]} {formatRange(session.start, session.end)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Room</dt>
          <dd className="mt-1">
            {roomById[session.roomId]?.code} · {roomById[session.roomId]?.capacity} seats
          </dd>
        </div>
        {meetingToday ? (
          <div className="col-span-2">
            <dt className="text-muted">Checked in</dt>
            <dd className="mt-1 tabular-nums">
              {attendanceCount} of {enrolled}
              {minute >= session.end ? " · closed" : minute >= session.start ? " · live" : ""}
            </dd>
          </div>
        ) : null}
      </dl>

      {role === "registry" ? (
        <form
          className="mt-5 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!preview.ok || unchanged) return;
            onSave({ day: draftDay, start: draftStart, roomId: draftRoom });
          }}
        >
          <label className="block text-sm font-medium" htmlFor="move-day">
            Day
          </label>
          <select
            id="move-day"
            className="field"
            value={draftDay}
            onChange={(event) => setDraftDay(Number(event.target.value))}
          >
            {DAYS.map((label, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
          <label className="block text-sm font-medium" htmlFor="move-start">
            Start · {duration} min
          </label>
          <select
            id="move-start"
            className="field"
            value={draftStart}
            onChange={(event) => setDraftStart(Number(event.target.value))}
          >
            {starts.map((start) => (
              <option key={start} value={start}>
                {formatRange(start, start + duration)}
              </option>
            ))}
          </select>
          <label className="block text-sm font-medium" htmlFor="move-room">
            Room
          </label>
          <select
            id="move-room"
            className="field"
            value={draftRoom}
            onChange={(event) => setDraftRoom(event.target.value)}
          >
            {ROOMS.map((room) => (
              <option key={room.id} value={room.id}>
                {room.code} · {room.name}
              </option>
            ))}
          </select>
          <p className={cn("text-sm", preview.ok ? "text-muted" : "text-danger")} role="status">
            {unchanged
              ? "Published time."
              : preview.ok
                ? "Room, lecturer, and cohort are free."
                : preview.reason}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="submit" disabled={!preview.ok || unchanged}>
              Move class
            </Button>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-5">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      )}
    </Modal>
  );
}
