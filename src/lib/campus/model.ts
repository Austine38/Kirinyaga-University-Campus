export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;
export const DAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;

export const OPEN_LEAD = 20;
export const LATE_AFTER = 15;
export const DAY_START = 8 * 60;
export const DAY_END = 18 * 60;

export const INITIAL_DAY = 1;
export const INITIAL_MINUTE = 9 * 60 + 11;


export type Role = "student" | "lecturer" | "registry" | "administrator";
export type MarkStatus = "present" | "late";
export type MarkMethod = "qr" | "code" | "pass";
export type RoomPhase = "live" | "opening" | "empty";
export type RollStatus = MarkStatus | "due" | "absent" | "upcoming";

export type Cohort = {
  id: string;
  label: string;
};

export type Room = {
  id: string;
  code: string;
  name: string;
  building: string;
  kind: string;
  capacity: number;
};

export type Lecturer = {
  id: string;
  name: string;
  short: string;
};

export type Student = {
  id: string;
  name: string;
  code: string;
  cohortId: string;
};

export type Course = {
  id: string;
  code: string;
  title: string;
  lecturerId: string;
  cohortId: string;
};

export type Session = {
  id: string;
  courseId: string;
  roomId: string;
  day: number;
  start: number;
  end: number;
};

export type AttendanceMark = {
  id: string;
  sessionId: string;
  day: number;
  studentId: string;
  minute: number;
  status: MarkStatus;
  method: MarkMethod;
};

export const COHORTS: Cohort[] = [
  { id: "cs2", label: "Computing, year 2" },
  { id: "ds1", label: "Design, year 1" },
  { id: "me3", label: "Mechanical, year 3" },
  { id: "da1", label: "Data, year 1" },
];

export const BUILDINGS = ["North Wing", "Quad Labs", "Studio Block", "Ash Hall"] as const;

export const ROOMS: Room[] = [
  { id: "nw101", code: "NW-101", name: "Lecture theatre", building: "North Wing", kind: "Lecture", capacity: 140 },
  { id: "nw102", code: "NW-102", name: "Second theatre", building: "North Wing", kind: "Lecture", capacity: 90 },
  { id: "nw210", code: "NW-210", name: "Seminar room", building: "North Wing", kind: "Seminar", capacity: 26 },
  { id: "nw214", code: "NW-214", name: "Small seminar", building: "North Wing", kind: "Seminar", capacity: 22 },
  { id: "ql01", code: "QL-01", name: "Computing lab", building: "Quad Labs", kind: "Lab", capacity: 32 },
  { id: "ql02", code: "QL-02", name: "Systems lab", building: "Quad Labs", kind: "Lab", capacity: 28 },
  { id: "ql14", code: "QL-14", name: "Project room", building: "Quad Labs", kind: "Lab", capacity: 12 },
  { id: "sb1", code: "SB-1", name: "Main studio", building: "Studio Block", kind: "Studio", capacity: 36 },
  { id: "sb2", code: "SB-2", name: "Critique room", building: "Studio Block", kind: "Studio", capacity: 16 },
  { id: "ahg", code: "AH-G", name: "Ash Hall", building: "Ash Hall", kind: "Hall", capacity: 220 },
];

export const LECTURERS: Lecturer[] = [
  { id: "l-okonkwo", name: "Dr Imani Okonkwo", short: "Okonkwo" },
  { id: "l-ellison", name: "Dr Jonah Ellison", short: "Ellison" },
  { id: "l-voss", name: "Prof Helen Voss", short: "Voss" },
  { id: "l-hale", name: "Dr Marcus Hale", short: "Hale" },
  { id: "l-raman", name: "Dr Priya Raman", short: "Raman" },
];

export const STUDENTS: Student[] = [
  { id: "s-amira", name: "Amira Hassan", code: "AH-20441", cohortId: "cs2" },
  { id: "s-leo", name: "Leo Park", code: "AH-20458", cohortId: "cs2" },
  { id: "s-noah", name: "Noah Berg", code: "AH-20462", cohortId: "cs2" },
  { id: "s-sofia", name: "Sofia Nguyen", code: "AH-20477", cohortId: "cs2" },
  { id: "s-jonah", name: "Jonah Adeyemi", code: "AH-20481", cohortId: "cs2" },
  { id: "s-maya", name: "Maya Chen", code: "AH-20490", cohortId: "cs2" },
  { id: "s-iris", name: "Iris Pell", code: "AH-25102", cohortId: "ds1" },
  { id: "s-theo", name: "Theo Lang", code: "AH-25118", cohortId: "ds1" },
  { id: "s-hana", name: "Hana Sato", code: "AH-25124", cohortId: "ds1" },
  { id: "s-omar", name: "Omar Farouk", code: "AH-25133", cohortId: "ds1" },
  { id: "s-cleo", name: "Cleo Ward", code: "AH-25140", cohortId: "ds1" },
  { id: "s-felix", name: "Felix Dorn", code: "AH-18301", cohortId: "me3" },
  { id: "s-aisha", name: "Aisha Bello", code: "AH-18314", cohortId: "me3" },
  { id: "s-owen", name: "Owen Price", code: "AH-18322", cohortId: "me3" },
  { id: "s-nina", name: "Nina Kovacs", code: "AH-18329", cohortId: "me3" },
  { id: "s-samir", name: "Samir Rahman", code: "AH-18336", cohortId: "me3" },
  { id: "s-elena", name: "Elena Vogt", code: "AH-31008", cohortId: "da1" },
  { id: "s-ben", name: "Ben Okoye", code: "AH-31015", cohortId: "da1" },
  { id: "s-ruth", name: "Ruth Abebe", code: "AH-31021", cohortId: "da1" },
  { id: "s-kai", name: "Kai Mendes", code: "AH-31028", cohortId: "da1" },
];

export const COURSES: Course[] = [
  { id: "cs210", code: "CS210", title: "Algorithms", lecturerId: "l-okonkwo", cohortId: "cs2" },
  { id: "cs240", code: "CS240", title: "Computer systems", lecturerId: "l-ellison", cohortId: "cs2" },
  { id: "ds110", code: "DS110", title: "Studio practice", lecturerId: "l-voss", cohortId: "ds1" },
  { id: "ds140", code: "DS140", title: "Visual systems", lecturerId: "l-voss", cohortId: "ds1" },
  { id: "me310", code: "ME310", title: "Thermofluids", lecturerId: "l-hale", cohortId: "me3" },
  { id: "me330", code: "ME330", title: "Structures", lecturerId: "l-hale", cohortId: "me3" },
  { id: "da510", code: "DA510", title: "Statistical models", lecturerId: "l-raman", cohortId: "da1" },
  { id: "da530", code: "DA530", title: "Data studio", lecturerId: "l-raman", cohortId: "da1" },
];

function session(
  id: string,
  courseId: string,
  roomId: string,
  day: number,
  sh: number,
  sm: number,
  eh: number,
  em: number,
): Session {
  return { id, courseId, roomId, day, start: sh * 60 + sm, end: eh * 60 + em };
}

export const SEED_SESSIONS: Session[] = [
  session("cs210-mon", "cs210", "ql01", 0, 9, 0, 10, 30),
  session("ds110-mon", "ds110", "sb1", 0, 9, 0, 12, 0),
  session("me310-mon", "me310", "nw102", 0, 10, 0, 11, 30),
  session("da510-mon", "da510", "nw210", 0, 11, 0, 12, 30),
  session("cs240-mon", "cs240", "ql02", 0, 14, 0, 15, 30),
  session("me330-mon", "me330", "nw101", 0, 14, 0, 15, 30),
  session("ds140-mon", "ds140", "sb2", 0, 15, 0, 17, 0),

  session("cs210-tue", "cs210", "ql01", 1, 9, 0, 10, 30),
  session("ds110-tue", "ds110", "sb1", 1, 9, 0, 11, 0),
  session("me310-tue", "me310", "nw102", 1, 9, 30, 11, 0),
  session("da510-tue", "da510", "nw210", 1, 11, 0, 12, 30),
  session("cs240-tue", "cs240", "ql02", 1, 13, 0, 14, 30),
  session("ds140-tue", "ds140", "sb1", 1, 14, 0, 16, 0),
  session("me330-tue", "me330", "nw101", 1, 15, 0, 16, 30),
  session("da530-tue", "da530", "ql14", 1, 15, 0, 16, 30),

  session("da510-wed", "da510", "nw210", 2, 9, 0, 10, 30),
  session("cs210-wed", "cs210", "nw214", 2, 10, 0, 11, 30),
  session("me310-wed", "me310", "nw101", 2, 11, 0, 12, 30),
  session("ds110-wed", "ds110", "sb1", 2, 13, 0, 16, 0),
  session("cs240-wed", "cs240", "ql01", 2, 14, 0, 15, 30),
  session("da530-wed", "da530", "ql02", 2, 16, 0, 17, 30),

  session("me330-thu", "me330", "nw102", 3, 9, 0, 10, 30),
  session("cs240-thu", "cs240", "ql02", 3, 9, 0, 10, 30),
  session("ds140-thu", "ds140", "sb2", 3, 10, 0, 12, 0),
  session("da510-thu", "da510", "ahg", 3, 11, 0, 12, 30),
  session("cs210-thu", "cs210", "ql01", 3, 14, 0, 15, 30),
  session("me310-thu", "me310", "nw101", 3, 14, 0, 15, 30),
  session("ds110-thu", "ds110", "sb1", 3, 15, 30, 17, 30),

  session("da530-fri", "da530", "ql14", 4, 9, 0, 11, 0),
  session("cs210-fri", "cs210", "nw210", 4, 9, 0, 10, 30),
  session("me330-fri", "me330", "nw102", 4, 10, 0, 11, 30),
  session("ds140-fri", "ds140", "sb1", 4, 11, 0, 13, 0),
  session("cs240-fri", "cs240", "ql02", 4, 13, 0, 14, 30),
];

export const courseById: Record<string, Course> = Object.fromEntries(COURSES.map((c) => [c.id, c]));
export const roomById: Record<string, Room> = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
export const lecturerById: Record<string, Lecturer> = Object.fromEntries(LECTURERS.map((l) => [l.id, l]));
export const studentById: Record<string, Student> = Object.fromEntries(STUDENTS.map((s) => [s.id, s]));
export const cohortById: Record<string, Cohort> = Object.fromEntries(COHORTS.map((c) => [c.id, c]));

export function studentsIn(cohortId: string) {
  return STUDENTS.filter((s) => s.cohortId === cohortId);
}

export function formatTime(minute: number) {
  const m = ((Math.floor(minute) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export function formatRange(start: number, end: number) {
  return `${formatTime(start)}–${formatTime(end)}`;
}

export function studentByCode(code: string) {
  const norm = code.trim().toUpperCase();
  return STUDENTS.find((s) => s.code === norm) ?? null;
}


export function overlaps(a: Session, b: Session) {
  return a.day === b.day && a.start < b.end && b.start < a.end;
}

export function findConflicts(sessions: Session[]) {
  const out: { a: string; b: string; reason: string }[] = [];
  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      const A = sessions[i];
      const B = sessions[j];
      if (!A || !B || !overlaps(A, B)) continue;
      const ca = courseById[A.courseId];
      const cb = courseById[B.courseId];
      if (!ca || !cb) continue;
      if (A.roomId === B.roomId) {
        const room = roomById[A.roomId];
        out.push({ a: A.id, b: B.id, reason: `${room?.code ?? "That room"} is already booked.` });
      } else if (ca.lecturerId === cb.lecturerId) {
        const lecturer = lecturerById[ca.lecturerId];
        out.push({ a: A.id, b: B.id, reason: `${lecturer?.name ?? "That lecturer"} is already teaching.` });
      } else if (ca.cohortId === cb.cohortId) {
        const cohort = cohortById[ca.cohortId];
        out.push({ a: A.id, b: B.id, reason: `${cohort?.label ?? "That cohort"} is already in class.` });
      }
    }
  }
  return out;
}

export function previewMove(
  sessions: Session[],
  id: string,
  next: { day: number; start: number; roomId: string },
): { ok: true; session: Session } | { ok: false; reason: string } {
  const current = sessions.find((s) => s.id === id);
  if (!current) return { ok: false, reason: "That class is no longer on the week." };
  const duration = current.end - current.start;
  if (next.start < DAY_START) return { ok: false, reason: "The teaching day starts at 08:00." };
  if (next.start + duration > DAY_END) return { ok: false, reason: "That runs past 18:00." };
  const updated: Session = {
    ...current,
    day: next.day,
    start: next.start,
    end: next.start + duration,
    roomId: next.roomId,
  };
  const trial = sessions.map((s) => (s.id === id ? updated : s));
  const hit = findConflicts(trial).find((c) => c.a === id || c.b === id);
  if (hit) return { ok: false, reason: hit.reason };
  return { ok: true, session: updated };
}

export function rollStatus(
  studentId: string,
  sessionItem: Session,
  day: number,
  minute: number,
  attendance: AttendanceMark[],
): RollStatus {
  const mark = attendance.find(
    (a) => a.sessionId === sessionItem.id && a.day === sessionItem.day && a.studentId === studentId,
  );
  if (mark) return mark.status;
  if (sessionItem.day < day) return "absent";
  if (sessionItem.day > day) return "upcoming";
  if (minute >= sessionItem.end) return "absent";
  if (minute >= sessionItem.start - OPEN_LEAD) return "due";
  return "upcoming";
}

export function markFor(studentId: string, sessionId: string, day: number, attendance: AttendanceMark[]) {
  return (
    attendance.find((a) => a.sessionId === sessionId && a.day === day && a.studentId === studentId) ?? null
  );
}

export function headcount(sessionId: string, day: number, attendance: AttendanceMark[]) {
  return attendance.filter((a) => a.sessionId === sessionId && a.day === day).length;
}

export function openSessionsFor(
  studentId: string,
  day: number,
  minute: number,
  sessions: Session[],
): Session[] {
  const student = studentById[studentId];
  if (!student) return [];
  return sessions.filter((session) => {
    if (session.day !== day) return false;
    const course = courseById[session.courseId];
    if (!course || course.cohortId !== student.cohortId) return false;
    return minute >= session.start - OPEN_LEAD && minute < session.end;
  });
}

export function roomSnapshot(room: Room, day: number, minute: number, sessions: Session[]) {
  const mine = sessions.filter((s) => s.roomId === room.id);
  const today = mine.filter((s) => s.day === day).sort((a, b) => a.start - b.start);
  const live = today.find((s) => minute >= s.start && minute < s.end) ?? null;
  const opening = today.find((s) => minute >= s.start - OPEN_LEAD && minute < s.start) ?? null;
  let upcoming: Session | null = null;
  let upcomingDay = day;
  if (!live && !opening) {
    const laterToday = today.find((s) => s.start > minute) ?? null;
    if (laterToday) {
      upcoming = laterToday;
    } else {
      for (let step = 1; step <= 4; step++) {
        const d = (day + step) % 5;
        const hit = mine.filter((s) => s.day === d).sort((a, b) => a.start - b.start)[0];
        if (hit) {
          upcoming = hit;
          upcomingDay = d;
          break;
        }
      }
    }
  }
  const phase: RoomPhase = live ? "live" : opening ? "opening" : "empty";
  return { phase, active: live ?? opening, upcoming, upcomingDay };
}

export function sessionProgress(sessionItem: Session, day: number, minute: number) {
  if (sessionItem.day !== day || minute <= sessionItem.start) return 0;
  if (minute >= sessionItem.end) return 1;
  return (minute - sessionItem.start) / (sessionItem.end - sessionItem.start);
}

export function isMine(sessionItem: Session, role: Role, studentId: string, lecturerId: string) {
  const course = courseById[sessionItem.courseId];
  if (!course) return false;
  if (role === "lecturer") return course.lecturerId === lecturerId;
  if (role === "student") return course.cohortId === studentById[studentId]?.cohortId;
  return true;
}

export function nextSessionFor(studentId: string, day: number, minute: number, sessions: Session[]) {
  const student = studentById[studentId];
  if (!student) return null;
  const mine = sessions
    .filter((s) => courseById[s.courseId]?.cohortId === student.cohortId)
    .sort((a, b) => a.day - b.day || a.start - b.start);
  const upcoming = mine.find((s) => s.day > day || (s.day === day && s.end > minute));
  return upcoming ?? null;
}

function makeMark(
  sessionId: string,
  day: number,
  studentId: string,
  minute: number,
  method: MarkMethod,
): AttendanceMark {
  return {
    id: `${sessionId}:${day}:${studentId}`,
    sessionId,
    day,
    studentId,
    minute,
    status: "present",
    method,
  };
}

function seedAttendance(): AttendanceMark[] {
  const marks: AttendanceMark[] = [];
  for (const item of SEED_SESSIONS) {
    if (item.day !== 0) continue;
    const course = courseById[item.courseId];
    if (!course) continue;
    studentsIn(course.cohortId).forEach((student, index) => {
      marks.push(makeMark(item.id, 0, student.id, item.start + 2 + (index % 4), "qr"));
    });
  }
  const tuesday: Array<[string, string, number]> = [
    ["cs210-tue", "s-leo", 9 * 60 + 1],
    ["cs210-tue", "s-noah", 9 * 60 + 3],
    ["cs210-tue", "s-sofia", 9 * 60 + 4],
    ["cs210-tue", "s-jonah", 9 * 60 + 6],
    ["ds110-tue", "s-iris", 9 * 60 + 2],
    ["ds110-tue", "s-theo", 9 * 60 + 5],
    ["ds110-tue", "s-hana", 9 * 60 + 8],
  ];
  for (const [sessionId, studentId, minute] of tuesday) {
    marks.push(makeMark(sessionId, 1, studentId, minute, "qr"));
  }
  return marks;
}

export const SEED_ATTENDANCE: AttendanceMark[] = seedAttendance();

const seedIssues = findConflicts(SEED_SESSIONS);
if (seedIssues.length > 0) {
  throw new Error(seedIssues.map((issue) => `${issue.a} vs ${issue.b}: ${issue.reason}`).join(" | "));
}
