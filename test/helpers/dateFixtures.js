"use strict";

function pad(value) {
  return String(value).padStart(2, "0");
}

function formatLocalDateTime(date) {
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join("-") + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getFutureLocalDateTime({ daysAhead = 7, hour = 9, minute = 0 } = {}) {
  const result = new Date();
  result.setDate(result.getDate() + daysAhead);
  result.setHours(hour, minute, 0, 0);
  return formatLocalDateTime(result);
}

function getNextWeekdayWindow({ weekday = 1, startHour = 9, secondaryHour = 11 } = {}) {
  const base = new Date();
  const offset = (weekday - base.getDay() + 7) % 7 || 7;

  base.setDate(base.getDate() + offset);
  base.setHours(startHour, 0, 0, 0);

  const secondary = new Date(base);
  secondary.setHours(secondaryHour, 0, 0, 0);

  const fromDate = new Date(base);
  fromDate.setHours(0, 0, 0, 0);

  return {
    availableAt: formatLocalDateTime(base),
    secondaryAvailableAt: formatLocalDateTime(secondary),
    fromDate: formatLocalDateTime(fromDate)
  };
}

module.exports = {
  getFutureLocalDateTime,
  getNextWeekdayWindow
};
