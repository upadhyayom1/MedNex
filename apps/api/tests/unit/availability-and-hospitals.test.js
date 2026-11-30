import { describe, expect, it } from 'vitest';
import {
  haversineDistanceMeters,
  OpenStreetMapClient,
} from '../../src/integrations/openstreetmap/osm.client.js';
import { computeAvailableSlots } from '../../src/modules/appointments/availability-slots.js';

describe('Doctor availability slot computation', () => {
  it('applies recurring slots, full/partial blocks, extra slots, booked overlaps, and timezone conversion', () => {
    // 2026-12-07 is Monday (dayOfWeek = 1)
    const slots = computeAvailableSlots({
      fromDate: '2026-12-07',
      toDate: '2026-12-08',
      doctorTimezone: 'UTC',
      requestedTimezone: 'Asia/Kolkata',
      recurringSlots: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '11:00', slotDurationMinutes: 30, isActive: true },
        { dayOfWeek: 2, startTime: '09:00', endTime: '10:00', slotDurationMinutes: 30, isActive: true },
      ],
      exceptions: [
        // Partial block on Monday 09:30-10:00
        { exceptionDate: '2026-12-07', startTime: '09:30', endTime: '10:00', isAvailable: false },
        // Extra slot on Monday 14:00-14:30
        { exceptionDate: '2026-12-07', startTime: '14:00', endTime: '14:30', isAvailable: true },
        // Full day block on Tuesday
        { exceptionDate: '2026-12-08', startTime: null, endTime: null, isAvailable: false },
      ],
      bookedAppointments: [
        // Booked Monday 10:00-10:30 UTC
        {
          startAt: new Date('2026-12-07T10:00:00.000Z'),
          endAt: new Date('2026-12-07T10:30:00.000Z'),
        },
      ],
      slotDurationMinutes: 30,
      now: new Date('2026-12-01T00:00:00.000Z'),
    });

    // Monday remaining: 09:00, 10:30, 14:00 UTC -> 14:30, 16:00, 19:30 IST. Tuesday blocked.
    expect(slots.map((s) => s.startAt)).toEqual([
      '2026-12-07T09:00:00.000Z',
      '2026-12-07T10:30:00.000Z',
      '2026-12-07T14:00:00.000Z',
    ]);
    expect(slots[0].localStartTime).toBe('14:30');
    expect(slots[0].timezone).toBe('Asia/Kolkata');
  });
});

describe('OpenStreetMap hospital adapter', () => {
  it('computes Haversine distance and normalizes Overpass POI responses', async () => {
    const dist = haversineDistanceMeters(28.6139, 77.209, 28.62, 77.215);
    expect(dist).toBeGreaterThan(700);
    expect(dist).toBeLessThan(1200);

    const client = new OpenStreetMapClient({
      fetchImpl: async () => ({
        ok: true,
        async json() {
          return {
            elements: [
              {
                type: 'way',
                id: 202,
                center: { lat: 28.63, lon: 77.22 },
                tags: {
                  name: 'Farther Clinic',
                  amenity: 'clinic',
                  'addr:city': 'New Delhi',
                },
              },
              {
                type: 'node',
                id: 101,
                lat: 28.615,
                lon: 77.21,
                tags: {
                  name: 'Ranger General Hospital',
                  amenity: 'hospital',
                  emergency: 'yes',
                  'addr:street': 'Command Ave',
                  'addr:city': 'New Delhi',
                  phone: '+91-11-5555-0100',
                },
              },
            ],
          };
        },
      }),
    });

    const places = await client.findNearbyHospitals({
      lat: 28.6139,
      lon: 77.209,
      radiusMeters: 5000,
      limit: 10,
    });

    expect(places).toHaveLength(2);
    expect(places[0].name).toBe('Ranger General Hospital');
    expect(places[0].emergency).toBe(true);
    expect(places[0].distanceMeters).toBeLessThan(places[1].distanceMeters);
  });
});
