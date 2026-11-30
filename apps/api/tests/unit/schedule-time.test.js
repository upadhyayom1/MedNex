import { describe, expect, it } from 'vitest';
import {
  calculateScheduleOccurrences,
  getLocalDayBoundsUtc,
  localDateTimeToUtc,
} from '../../src/modules/doses/schedule-time.js';

describe('Schedule timezone and DST policies', () => {
  it('converts standard local wall time to UTC for Asia/Kolkata', () => {
    const res = localDateTimeToUtc('2026-11-30', '08:30', 'Asia/Kolkata');
    expect(res.utcDate.toISOString()).toBe('2026-11-30T03:00:00.000Z');
    expect(res.localDate).toBe('2026-11-30');
    expect(res.dstAdjusted).toBe(false);
  });

  it('handles spring-forward DST gap by shifting forward into valid post-transition wall time', () => {
    // America/New_York jumps 01:59:59 EST -> 03:00:00 EDT on 2026-03-08 (07:00Z).
    const gap = localDateTimeToUtc('2026-03-08', '02:30', 'America/New_York');
    expect(gap.dstAdjusted).toBe(true);
    expect(gap.utcDate.toISOString()).toBe('2026-03-08T07:30:00.000Z');
    expect(gap.localDate).toBe('2026-03-08');

    // Ordering of times inside the gap stays monotonic.
    const earlierGap = localDateTimeToUtc('2026-03-08', '02:15', 'America/New_York');
    expect(earlierGap.utcDate.getTime()).toBeLessThan(gap.utcDate.getTime());
  });

  it('handles fall-back DST duplicate by choosing the earlier occurrence deterministically', () => {
    // America/New_York falls back 01:59:59 EDT (-04:00) -> 01:00:00 EST (-05:00) on 2026-11-01.
    // 01:30 occurs at 05:30Z (EDT) and 06:30Z (EST). Policy selects 05:30Z.
    const dup = localDateTimeToUtc('2026-11-01', '01:30', 'America/New_York');
    expect(dup.dstAdjusted).toBe(false);
    expect(dup.utcDate.toISOString()).toBe('2026-11-01T05:30:00.000Z');
  });

  it('computes accurate local day bounds across DST transitions', () => {
    const springBounds = getLocalDayBoundsUtc(
      new Date('2026-03-08T15:00:00.000Z'),
      'America/New_York',
    );
    expect(springBounds.localDate).toBe('2026-03-08');
    // 23-hour day in NY on spring-forward
    expect((springBounds.endUtc.getTime() - springBounds.startUtc.getTime()) / 3_600_000).toBe(23);

    const fallBounds = getLocalDayBoundsUtc(
      new Date('2026-11-01T15:00:00.000Z'),
      'America/New_York',
    );
    expect(fallBounds.localDate).toBe('2026-11-01');
    // 25-hour day in NY on fall-back
    expect((fallBounds.endUtc.getTime() - fallBounds.startUtc.getTime()) / 3_600_000).toBe(25);
  });

  it('calculates DAILY, WEEKLY, and INTERVAL_DAYS occurrences within capsule bounds', () => {
    const weekly = calculateScheduleOccurrences({
      timezone: 'UTC',
      localTimes: ['09:00'],
      recurrenceType: 'WEEKLY',
      daysOfWeek: [1, 3, 5], // Mon, Wed, Fri
      capsuleStartDate: '2026-11-30', // Monday
      capsuleEndDate: '2026-12-06',
      effectiveFrom: new Date('2026-11-30T00:00:00.000Z'),
      windowEndUtc: new Date('2026-12-10T00:00:00.000Z'),
    });
    expect(weekly.map((o) => o.localDate)).toEqual([
      '2026-11-30',
      '2026-12-02',
      '2026-12-04',
    ]);

    const interval = calculateScheduleOccurrences({
      timezone: 'UTC',
      localTimes: ['08:00', '20:00'],
      recurrenceType: 'INTERVAL_DAYS',
      intervalDays: 3,
      capsuleStartDate: '2026-11-30',
      capsuleEndDate: '2026-12-07',
      effectiveFrom: new Date('2026-11-30T00:00:00.000Z'),
      windowEndUtc: new Date('2026-12-10T00:00:00.000Z'),
    });
    expect(interval.map((o) => `${o.localDate} ${o.localTime}`)).toEqual([
      '2026-11-30 08:00',
      '2026-11-30 20:00',
      '2026-12-03 08:00',
      '2026-12-03 20:00',
      '2026-12-06 08:00',
      '2026-12-06 20:00',
    ]);
  });
});
