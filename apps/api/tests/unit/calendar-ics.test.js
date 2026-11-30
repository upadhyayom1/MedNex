import { describe, expect, it } from 'vitest';
import { buildIcsCalendar } from '../../src/modules/calendar/ics.js';

describe('RFC 5545 ICS calendar builder', () => {
  it('formats CRLF VCALENDAR with stable UIDs and escaped text', () => {
    const ics = buildIcsCalendar({
      calendarName: 'Ranger, Schedule; v1',
      now: new Date('2026-11-30T10:00:00.000Z'),
      events: [
        {
          uid: 'mednex-dose-123@mednex.local',
          startAt: new Date('2026-12-01T08:00:00.000Z'),
          endAt: new Date('2026-12-01T08:15:00.000Z'),
          summary: 'Ranger Med-Core Scheduled Dose',
          description: 'Line 1\nLine 2; details, ok',
          status: 'CONFIRMED',
        },
      ],
    });

    expect(ics.includes('\r\n')).toBe(true);
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('UID:mednex-dose-123@mednex.local\r\n');
    expect(ics).toContain('DTSTART:20261201T080000Z\r\n');
    expect(ics).toContain('DTEND:20261201T081500Z\r\n');
    expect(ics).toContain('DESCRIPTION:Line 1\\nLine 2\\; details\\, ok\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');
  });
});
