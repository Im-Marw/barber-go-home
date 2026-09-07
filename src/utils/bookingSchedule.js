function pad(value) {
  return String(value).padStart(2, "0");
}

function parseTimeString(value) {
  const normalized = String(value || "").trim();

  if (!/^\d{2}:\d{2}$/.test(normalized)) {
    return null;
  }

  const [hours, minutes] = normalized.split(":").map(Number);

  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return hours * 60 + minutes;
}

// Dostupnost si barber zadává v místním čase ("pondělí 9:00-12:00"), takže se i sloty
// musí počítat v místním čase. Dřív to běželo v UTC a barberova devátá vycházela
// klientovi na jedenáctou. Zóna je přibitá v src/config/timezone.js.
function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addLocalDays(date, days) {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function setLocalTime(baseDate, minutesOfDay) {
  const hours = Math.floor(minutesOfDay / 60);
  const minutes = minutesOfDay % 60;

  // setHours zvládne i přechod na letní/zimní čas — Date si posun dopočítá sám.
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    hours,
    minutes,
    0,
    0
  );
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function buildBookingSlots({
  availabilityWindows = [],
  blockedRanges = [],
  existingBookings = [],
  slotDurationMinutes = 60,
  bufferMinutes = 0,
  minimumNoticeHours = 0,
  availableAt = null,
  now = new Date(),
  days = 14
} = {}) {
  const safeDuration = Math.max(15, Number(slotDurationMinutes) || 60);
  const safeBuffer = Math.max(0, Number(bufferMinutes) || 0);
  const safeNoticeHours = Math.max(0, Number(minimumNoticeHours) || 0);
  const safeDays = Math.max(1, Math.min(Number(days) || 14, 31));
  const nowDate = now instanceof Date ? now : new Date(now);
  const notBefore = new Date(nowDate.getTime() + safeNoticeHours * 60 * 60 * 1000);
  const minAvailableAt = availableAt ? new Date(availableAt) : null;
  const windowMap = new Map();
  const slots = [];

  availabilityWindows.forEach((window) => {
    const weekday = Number(window.weekday);
    const startMinutes = parseTimeString(window.start_time || window.startTime);
    const endMinutes = parseTimeString(window.end_time || window.endTime);

    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || startMinutes === null || endMinutes === null || endMinutes <= startMinutes) {
      return;
    }

    if (!windowMap.has(weekday)) {
      windowMap.set(weekday, []);
    }

    windowMap.get(weekday).push({ startMinutes, endMinutes });
  });

  for (let offset = 0; offset < safeDays; offset += 1) {
    const dayStart = addLocalDays(startOfLocalDay(notBefore), offset);
    const dayWeekday = dayStart.getDay();
    const windows = windowMap.get(dayWeekday) || [];

    windows.forEach(({ startMinutes, endMinutes }) => {
      for (let cursor = startMinutes; cursor + safeDuration <= endMinutes; cursor += safeDuration) {
        const slotStart = setLocalTime(dayStart, cursor);
        const slotEnd = new Date(slotStart.getTime() + safeDuration * 60 * 1000);
        const slotEndWithBuffer = new Date(slotEnd.getTime() + safeBuffer * 60 * 1000);

        if (slotStart < notBefore) {
          continue;
        }

        if (minAvailableAt && slotStart < minAvailableAt) {
          continue;
        }

        const blocked = blockedRanges.some((range) => {
          const blockedStart = new Date(range.starts_at || range.startsAt);
          const blockedEnd = new Date(range.ends_at || range.endsAt);
          return overlaps(slotStart, slotEndWithBuffer, blockedStart, blockedEnd);
        });

        if (blocked) {
          continue;
        }

        const hasBookingConflict = existingBookings.some((booking) => {
          const bookingStart = new Date(booking.requested_at || booking.requestedAt);
          const bookingEnd = new Date(
            booking.ends_at
              || booking.endsAt
              || bookingStart.getTime() + safeDuration * 60 * 1000
          );
          return overlaps(slotStart, slotEndWithBuffer, bookingStart, bookingEnd);
        });

        if (hasBookingConflict) {
          continue;
        }

        slots.push({
          starts_at: slotStart.toISOString(),
          ends_at: slotEnd.toISOString(),
          label: `${pad(slotStart.getHours())}:${pad(slotStart.getMinutes())}`
        });
      }
    });
  }

  return slots;
}

module.exports = {
  buildBookingSlots,
  overlaps,
  parseTimeString
};
