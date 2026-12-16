import { strict as assert } from "node:assert";
import test from "node:test";
import { getNairobiClock } from "./clock.ts";

test("formats time and date in Nairobi regardless of host timezone", () => {
  const clock = getNairobiClock(new Date("2026-12-08T17:51:20.000Z"));
  assert.equal(clock.weekday, "Tuesday");
  assert.equal(clock.minute, 20 * 60 + 51);
  assert.equal(clock.timeLabel, "20:51:20");
  assert.equal(clock.dateLabel, "Tuesday, 8 December 2026");
});

test("maps weekend dates outside the five-day teaching schedule", () => {
  const saturday = getNairobiClock(new Date("2026-12-12T09:00:00.000Z"));
  assert.equal(saturday.weekday, "Saturday");
  assert.equal(saturday.day, 5);
});
