export function occupancyCapacityReading(
  capacity: number,
  occupants: number,
): { stored: number; available: number; percentage: number; excessReadingClamped: boolean } {
  if (!Number.isInteger(capacity) || capacity < 0) throw new Error("Room capacity must be a non-negative integer.");
  if (!Number.isInteger(occupants) || occupants < 0) throw new Error("Occupancy must be a non-negative integer.");
  const stored = Math.min(occupants, capacity);
  return {
    stored,
    available: Math.max(0, capacity - stored),
    percentage: capacity === 0 ? 0 : (stored / capacity) * 100,
    excessReadingClamped: stored !== occupants,
  };
}

export function repeatedOccurrenceKey(occurrenceId: string, studentId: string): string {
  if (!occurrenceId || !studentId) throw new Error("Occurrence and student identifiers are required.");
  return `${occurrenceId}:${studentId}`;
}
