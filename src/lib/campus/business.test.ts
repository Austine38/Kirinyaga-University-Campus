import { strict as assert } from "node:assert";
import test from "node:test";
import { occupancyCapacityReading, repeatedOccurrenceKey } from "./business.ts";

test("occupancy percentage and available capacity use room capacity", () => {
  assert.deepEqual(occupancyCapacityReading(40, 10), {
    stored: 10,
    available: 30,
    percentage: 25,
    excessReadingClamped: false,
  });
});

test("negative readings are rejected", () => {
  assert.throws(() => occupancyCapacityReading(40, -1), /non-negative/);
});

test("readings above capacity are clamped", () => {
  const reading = occupancyCapacityReading(40, 50);
  assert.equal(reading.stored, 40);
  assert.equal(reading.available, 0);
  assert.equal(reading.percentage, 100);
  assert.equal(reading.excessReadingClamped, true);
});

test("attendance uniqueness includes occurrence rather than weekday only", () => {
  assert.equal(repeatedOccurrenceKey("occ-2026-12-08", "student-1"), "occ-2026-12-08:student-1");
  assert.notEqual(
    repeatedOccurrenceKey("occ-2026-12-08", "student-1"),
    repeatedOccurrenceKey("occ-2026-12-15", "student-1"),
  );
});
