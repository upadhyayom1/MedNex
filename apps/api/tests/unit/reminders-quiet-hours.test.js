import { describe, expect, it } from 'vitest';
import {
  getQuietHoursEndUtc,
  isQuietHoursActive,
} from '../../src/modules/reminders/reminders.service.js';

describe('Reminder quiet hours & high-urgency override', () => {
  it('detects overnight quiet hours (22:00-07:00) in local timezone', () => {
    // 2026-11-30T17:30:00Z = 23:00 Asia/Kolkata (inside 22:00-07:00)
    expect(
      isQuietHoursActive({
        date: new Date('2026-11-30T17:30:00.000Z'),
        timeZone: 'Asia/Kolkata',
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
        reminderType: 'UPCOMING',
      }),
    ).toBe(true);

    // 2026-11-30T06:00:00Z = 11:30 Asia/Kolkata (outside 22:00-07:00)
    expect(
      isQuietHoursActive({
        date: new Date('2026-11-30T06:00:00.000Z'),
        timeZone: 'Asia/Kolkata',
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
        reminderType: 'UPCOMING',
      }),
    ).toBe(false);
  });

  it('never suppresses high-urgency alerts during quiet hours', () => {
    for (const reminderType of ['HIGH_RISK_EARLY', 'MISSED', 'URGENT_CARE']) {
      expect(
        isQuietHoursActive({
          date: new Date('2026-11-30T17:30:00.000Z'),
          timeZone: 'Asia/Kolkata',
          quietHoursStart: '22:00',
          quietHoursEnd: '07:00',
          reminderType,
        }),
      ).toBe(false);
    }
  });

  it('computes quiet-hours end UTC across midnight', () => {
    // 23:00 IST on Nov 30 -> ends 07:00 IST on Dec 1 (01:30Z Dec 1)
    const endUtc = getQuietHoursEndUtc({
      date: new Date('2026-11-30T17:30:00.000Z'),
      timeZone: 'Asia/Kolkata',
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
    });
    expect(endUtc.toISOString()).toBe('2026-12-01T01:30:00.000Z');
  });
});
