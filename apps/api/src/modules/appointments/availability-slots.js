import {
  addDaysToLocalDate,
  getLocalDateString,
  getWeekdayOfLocalDate,
  getZonedParts,
  localDateTimeToUtc,
} from '../doses/schedule-time.js';

function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToHHmm(totalMins) {
  const h = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const m = String(totalMins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function formatLocalHHmm(date, timeZone) {
  const p = getZonedParts(date, timeZone);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

function overlaps(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

/**
 * Pure slot generator applying recurring availability, exceptions, and existing active bookings.
 */
export function computeAvailableSlots({
  fromDate,
  toDate,
  doctorTimezone,
  requestedTimezone = doctorTimezone,
  recurringSlots = [],
  exceptions = [],
  bookedAppointments = [],
  slotDurationMinutes = 30,
  now = new Date(),
}) {
  const results = [];
  const seenKeys = new Set();

  let currentDate = fromDate;
  while (currentDate <= toDate) {
    const weekday = getWeekdayOfLocalDate(currentDate);
    const dayExceptions = exceptions.filter((e) => e.exceptionDate === currentDate);
    const hasFullDayBlock = dayExceptions.some(
      (e) => !e.isAvailable && (!e.startTime || !e.endTime),
    );

    if (!hasFullDayBlock) {
      const blockedIntervals = dayExceptions
        .filter((e) => !e.isAvailable && e.startTime && e.endTime)
        .map((e) => ({
          start: localDateTimeToUtc(currentDate, e.startTime, doctorTimezone).utcDate,
          end: localDateTimeToUtc(currentDate, e.endTime, doctorTimezone).utcDate,
        }));

      const candidateWindows = [];
      for (const rec of recurringSlots) {
        if (rec.isActive !== false && rec.dayOfWeek === weekday) {
          candidateWindows.push({
            startTime: rec.startTime,
            endTime: rec.endTime,
            duration: rec.slotDurationMinutes ?? slotDurationMinutes,
          });
        }
      }
      for (const ex of dayExceptions) {
        if (ex.isAvailable && ex.startTime && ex.endTime) {
          candidateWindows.push({
            startTime: ex.startTime,
            endTime: ex.endTime,
            duration: slotDurationMinutes,
          });
        }
      }

      for (const win of candidateWindows) {
        const startM = timeToMinutes(win.startTime);
        const endM = timeToMinutes(win.endTime);
        const dur = win.duration;

        for (let m = startM; m + dur <= endM; m += dur) {
          const slotStartUtc = localDateTimeToUtc(
            currentDate,
            minutesToHHmm(m),
            doctorTimezone,
          ).utcDate;
          const slotEndUtc = new Date(slotStartUtc.getTime() + dur * 60_000);

          if (slotStartUtc <= now) {
            continue;
          }
          if (blockedIntervals.some((b) => overlaps(slotStartUtc, slotEndUtc, b.start, b.end))) {
            continue;
          }
          if (
            bookedAppointments.some((appt) =>
              overlaps(slotStartUtc, slotEndUtc, appt.startAt, appt.endAt),
            )
          ) {
            continue;
          }

          const key = `${slotStartUtc.toISOString()}:${slotEndUtc.toISOString()}`;
          if (seenKeys.has(key)) {
            continue;
          }
          seenKeys.add(key);

          results.push({
            startAt: slotStartUtc.toISOString(),
            endAt: slotEndUtc.toISOString(),
            localDate: getLocalDateString(slotStartUtc, requestedTimezone),
            localStartTime: formatLocalHHmm(slotStartUtc, requestedTimezone),
            localEndTime: formatLocalHHmm(slotEndUtc, requestedTimezone),
            timezone: requestedTimezone,
          });
        }
      }
    }

    currentDate = addDaysToLocalDate(currentDate, 1);
  }

  return results.sort((a, b) => a.startAt.localeCompare(b.startAt));
}
