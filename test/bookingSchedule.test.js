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
  // Dostupnost barbera je v místním čase, takže i sloty a kolize se počítají místně.
  // Pondělí 22. 6. 2026, okno 09:00-12:00 => sloty 09:00, 10:00 a 11:00.
  const local = (day, hour) => new Date(2026, 5, day, hour, 0, 0, 0);

  const slots = buildBookingSlots({
    availabilityWindows: [
      { weekday: 1, start_time: "09:00", end_time: "12:00" }
    ],
    blockedRanges: [
      // barber si blokuje 10:00-11:00
      { starts_at: local(22, 10).toISOString(), ends_at: local(22, 11).toISOString() }
    ],
    existingBookings: [
      // 11:00 už má rezervované
      { requested_at: local(22, 11).toISOString(), ends_at: local(22, 12).toISOString() }
    ],
    slotDurationMinutes: 60,
    minimumNoticeHours: 2,
    now: local(20, 8),
    days: 5
  });

  assert.deepEqual(slots.map((slot) => slot.starts_at), [
    local(22, 9).toISOString()
  ]);
  assert.deepEqual(slots.map((slot) => slot.label), ["09:00"]);
});

test("buildBookingSlots labels slots in local time, not UTC", () => {
  const slots = buildBookingSlots({
    availabilityWindows: [
      { weekday: 1, start_time: "09:00", end_time: "11:00" }
    ],
    slotDurationMinutes: 60,
    minimumNoticeHours: 0,
    now: new Date(2026, 5, 20, 8, 0, 0, 0),
    days: 5
  });

  // Popisek musí odpovídat tomu, co barber zadal do dostupnosti.
  assert.deepEqual(slots.map((slot) => slot.label), ["09:00", "10:00"]);
  assert.equal(new Date(slots[0].starts_at).getHours(), 9);
});
