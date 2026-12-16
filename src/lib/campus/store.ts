import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  INITIAL_DAY,
  INITIAL_MINUTE,
  SEED_ATTENDANCE,
  SEED_SESSIONS,
  type AttendanceMark,
  type Role,
  type Session,
  previewMove,
} from "@/lib/campus/model";

type CampusState = {
  day: number;
  minute: number;
  playing: boolean;
  rate: number;
  role: Role;
  studentId: string;
  lecturerId: string;
  sessions: Session[];
  attendance: AttendanceMark[];
  setDay: (day: number) => void;
  setMinute: (minute: number) => void;
  setPlaying: (playing: boolean) => void;
  cycleRate: () => void;
  setRole: (role: Role) => void;
  setStudentId: (studentId: string) => void;
  setLecturerId: (lecturerId: string) => void;
  advance: (mins: number) => void;
  clearMark: (sessionId: string, day: number, studentId: string) => void;
  moveSession: (id: string, next: { day: number; start: number; roomId: string }) => { ok: true } | { ok: false; reason: string };
  reset: () => void;
};

const seed = () => ({
  day: INITIAL_DAY,
  minute: INITIAL_MINUTE,
  playing: true,
  rate: 1,
  role: "student" as Role,
  studentId: "s-amira",
  lecturerId: "l-okonkwo",
  sessions: SEED_SESSIONS.map((s) => ({ ...s })),
  attendance: SEED_ATTENDANCE.map((a) => ({ ...a })),
});

export const useCampus = create<CampusState>()(
  persist(
    (set, get) => ({
      ...seed(),
      setDay: (day) => set({ day }),
      setMinute: (minute) => set({ minute: Math.max(0, Math.min(24 * 60 - 1, minute)) }),
      setPlaying: (playing) => set({ playing }),
      cycleRate: () => set({ rate: get().rate === 1 ? 5 : get().rate === 5 ? 20 : 1 }),
      setRole: (role) => set({ role }),
      setStudentId: (studentId) => set({ studentId }),
      setLecturerId: (lecturerId) => set({ lecturerId }),
      advance: (mins) => {
        let minute = get().minute + mins;
        let day = get().day;
        while (minute >= 24 * 60) {
          minute -= 24 * 60;
          day = (day + 1) % 5;
        }
        set({ minute, day });
      },
      clearMark: (sessionId, day, studentId) =>
        set({
          attendance: get().attendance.filter(
            (a) => !(a.sessionId === sessionId && a.day === day && a.studentId === studentId),
          ),
        }),
      moveSession: (id, next) => {
        const result = previewMove(get().sessions, id, next);
        if (!result.ok) return result;
        set({ sessions: get().sessions.map((s) => (s.id === id ? result.session : s)) });
        return { ok: true };
      },
      reset: () => set(seed()),
    }),
    {
      name: "ashmere-v1",
      skipHydration: true,
      storage: createJSONStorage(() =>
        typeof window === "undefined"
          ? { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }
          : localStorage,
      ),
      partialize: (s) => ({
        day: s.day,
        minute: s.minute,
        playing: s.playing,
        rate: s.rate,
        role: s.role,
        studentId: s.studentId,
        lecturerId: s.lecturerId,
        sessions: s.sessions,
        attendance: s.attendance,
      }),
    },
  ),
);
