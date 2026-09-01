const test = require("node:test");
const assert = require("node:assert/strict");

const { buildBookingSlots, parseTimeString, overlaps } = require("../src/utils/bookingSchedule");

test("parseTimeString validates HH:MM values", () => {
  assert.equal(parseTimeString("09:30"), 570);
  assert.equal(parseTimeString("24:00"), null);
  assert.equal(parseTimeString("9:30"), null);
});

test("overlaps detects time range collisions", () => {
  const aStart = new Date("2026-06-20T09:00:00Z");
  const aEnd = new Date("2026-06-20T10:00:00Z");
  const bStart = new Date("2026-06-20T09:30:00Z");
  const bEnd = new Date("2026-06-20T10:30:00Z");

  assert.equal(overlaps(aStart, aEnd, bStart, bEnd), true);
  assert.equal(overlaps(aStart, aEnd, new Date("2026-06-20T10:00:00Z"), new Date("2026-06-20T11:00:00Z")), false);
});

test("buildBookingSlots skips blocked and booked slots and respects notice", () => {
  const slots = buildBookingSlots({
    availabilityWindows: [
      { weekday: 1, start_time: "09:00", end_time: "12:00" }
    ],
    blockedRanges: [
      { starts_at: "2026-06-22T10:00:00Z", ends_at: "2026-06-22T11:00:00Z" }
    ],
    existingBookings: [
      { requested_at: "2026-06-22T11:00:00Z", ends_at: "2026-06-22T12:00:00Z" }
    ],
    slotDurationMinutes: 60,
    minimumNoticeHours: 2,
    now: new Date("2026-06-20T08:00:00Z"),
    days: 5
  });

  assert.deepEqual(slots.map((slot) => slot.starts_at), [
    "2026-06-22T09:00:00.000Z"
  ]);
});
