import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';

export const nearbyHospitalsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  radiusMeters: z.coerce.number().int().min(500).max(50000).default(5000),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const HospitalPlaceSchema = z.object({
  externalId: z.string(),
  name: z.string(),
  category: z.string(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  emergency: z.boolean(),
  lat: z.number(),
  lon: z.number(),
  distanceMeters: z.number().int(),
});

openApiRegistry.register('HospitalPlace', HospitalPlaceSchema);
