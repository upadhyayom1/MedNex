const dtfCache = new Map();

function getFormatter(timeZone) {
  let fmt = dtfCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    dtfCache.set(timeZone, fmt);
  }
  return fmt;
}

export function getZonedParts(date, timeZone) {
  const parts = getFormatter(timeZone).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

export function formatLocalDate(parts) {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalDateString(date, timeZone) {
  return formatLocalDate(getZonedParts(date, timeZone));
}

export function addDaysToLocalDate(localDate, deltaDays) {
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 0, 0, 0, 0));
  return formatLocalDate({
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  });
}

export function diffLocalDays(fromLocalDate, toLocalDate) {
  const [fy, fm, fd] = fromLocalDate.split('-').map(Number);
  const [ty, tm, td] = toLocalDate.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function getWeekdayOfLocalDate(localDate) {
  const [y, m, d] = localDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function getTimezoneOffsetMs(utcMs, timeZone) {
  const parts = getZonedParts(new Date(utcMs), timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, 0);
  return asUtc - utcMs;
}

function matchesWallClock(utcMs, timeZone, year, month, day, hour, minute) {
  const p = getZonedParts(new Date(utcMs), timeZone);
  return p.year === year && p.month === month && p.day === day && p.hour === hour && p.minute === minute;
}

/**
 * Converts a local wall-clock date ("YYYY-MM-DD") and time ("HH:mm") in an IANA timezone to a UTC Date.
 *
 * DST Policies:
 * - Spring-forward gap (nonexistent wall time): shifts forward by the transition offset into the
 *   first valid wall time after the gap, preserving monotonic time order.
 * - Fall-back duplicate (ambiguous wall time): deterministically chooses the earlier (first) occurrence.
 */
export function localDateTimeToUtc(localDate, localTime, timeZone) {
  const [year, month, day] = localDate.split('-').map(Number);
  const [hour, minute] = localTime.split(':').map(Number);

  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const offset1 = getTimezoneOffsetMs(wallAsUtc, timeZone);
  let candidate = wallAsUtc - offset1;

  if (!matchesWallClock(candidate, timeZone, year, month, day, hour, minute)) {
    // Either offset changed near wallAsUtc or wall time is in a spring-forward gap.
    const offset2 = getTimezoneOffsetMs(candidate, timeZone);
    const secondCandidate = wallAsUtc - offset2;
    if (matchesWallClock(secondCandidate, timeZone, year, month, day, hour, minute)) {
      candidate = secondCandidate;
    } else {
      // Nonexistent wall-clock time inside a spring-forward gap:
      // candidate is already shifted forward into valid post-transition wall time.
      const resolved = new Date(candidate);
      return {
        utcDate: resolved,
        localDate: getLocalDateString(resolved, timeZone),
        dstAdjusted: true,
      };
    }
  }

  // Handle fall-back ambiguity: prefer the earlier occurrence if candidate - 60m or - 30m also matches.
  for (const deltaMs of [60 * 60 * 1000, 30 * 60 * 1000]) {
    const earlier = candidate - deltaMs;
    if (matchesWallClock(earlier, timeZone, year, month, day, hour, minute)) {
      candidate = earlier;
    }
  }

  const utcDate = new Date(candidate);
  return {
    utcDate,
    localDate,
    dstAdjusted: false,
  };
}

/**
 * Computes UTC [startUtc, endUtc) boundaries for a Ranger's local calendar day.
 */
export function getLocalDayBoundsUtc(referenceDate, timeZone) {
  const localDate = getLocalDateString(referenceDate, timeZone);
  const nextLocalDate = addDaysToLocalDate(localDate, 1);
  const startUtc = localDateTimeToUtc(localDate, '00:00', timeZone).utcDate;
  const endUtc = localDateTimeToUtc(nextLocalDate, '00:00', timeZone).utcDate;
  return { localDate, startUtc, endUtc };
}

/**
 * Pure occurrence calculation across a local date range [fromDate, toDate] inclusive.
 */
export function calculateScheduleOccurrences({
  timezone,
  localTimes,
  recurrenceType,
  daysOfWeek = [],
  intervalDays = 1,
  capsuleStartDate,
  capsuleEndDate = null,
  effectiveFrom,
  effectiveTo = null,
  windowEndUtc,
}) {
  const sortedTimes = [...new Set(localTimes)].sort();
  const effectiveStartDate = getLocalDateString(effectiveFrom, timezone);
  const windowEndDate = getLocalDateString(windowEndUtc, timezone);

  let currentDate = effectiveStartDate > capsuleStartDate ? effectiveStartDate : capsuleStartDate;
  const maxDate =
    capsuleEndDate && capsuleEndDate < windowEndDate ? capsuleEndDate : windowEndDate;

  const daySet = new Set(daysOfWeek);
  const results = [];

  while (currentDate <= maxDate) {
    let matchesDay = false;
    if (recurrenceType === 'DAILY') {
      matchesDay = true;
    } else if (recurrenceType === 'WEEKLY') {
      matchesDay = daySet.has(getWeekdayOfLocalDate(currentDate));
    } else if (recurrenceType === 'INTERVAL_DAYS') {
      const daysSinceStart = diffLocalDays(capsuleStartDate, currentDate);
      matchesDay = daysSinceStart >= 0 && daysSinceStart % intervalDays === 0;
    }

    if (matchesDay) {
      for (const localTime of sortedTimes) {
        const { utcDate, localDate, dstAdjusted } = localDateTimeToUtc(
          currentDate,
          localTime,
          timezone,
        );
        if (utcDate < effectiveFrom) {
          continue;
        }
        if (effectiveTo && utcDate >= effectiveTo) {
          continue;
        }
        if (utcDate > windowEndUtc) {
          continue;
        }
        results.push({
          dueAt: utcDate,
          localDate,
          localTime,
          dstAdjusted,
        });
      }
    }

    currentDate = addDaysToLocalDate(currentDate, 1);
  }

  return results.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
}
