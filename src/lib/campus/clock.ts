const NAIROBI_TIME_ZONE = "Africa/Nairobi";

const clockFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: NAIROBI_TIME_ZONE,
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const weekdayIndex: Record<string, number> = {
  Monday: 0,
  Tuesday: 1,
  Wednesday: 2,
  Thursday: 3,
  Friday: 4,
  Saturday: 5,
  Sunday: 6,
};

export type NairobiClock = {
  day: number;
  minute: number;
  weekday: string;
  dateLabel: string;
  timeLabel: string;
};

export function getNairobiClock(now = new Date()): NairobiClock {
  const parts = Object.fromEntries(
    clockFormatter.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  const weekday = parts.weekday ?? "Monday";
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  const second = parts.second ?? "00";

  return {
    day: weekdayIndex[weekday] ?? 0,
    minute: hour * 60 + minute,
    weekday,
    dateLabel: `${weekday}, ${parts.day} ${parts.month} ${parts.year}`,
    timeLabel: `${parts.hour}:${parts.minute}:${second}`,
  };
}
