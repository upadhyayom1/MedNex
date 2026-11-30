import { getRedis } from '../../config/redis.js';
import { AppError } from '../../common/errors.js';
import { OpenStreetMapClient } from '../../integrations/openstreetmap/osm.client.js';

const CACHE_TTL_SECONDS = 300;

export class HospitalService {
  constructor(osmClient = new OpenStreetMapClient()) {
    this.osmClient = osmClient;
  }

  async findNearby({ lat, lon, radiusMeters, limit }) {
    const cacheKey = `hospitals:v1:${lat.toFixed(3)}:${lon.toFixed(3)}:${radiusMeters}:${limit}`;

    try {
      const redis = getRedis();
      if (redis.status === 'wait') {
        await redis.connect();
      }
      const cached = await redis.get(cacheKey);
      if (cached) {
        return {
          provider: 'OpenStreetMap',
          cached: true,
          items: JSON.parse(cached),
        };
      }
    } catch {
      // Cache read failure is non-fatal; fall through to live query.
    }

    let items;
    try {
      items = await this.osmClient.findNearbyHospitals({ lat, lon, radiusMeters, limit });
    } catch {
      throw AppError.integrationUnavailable('Nearby hospitals provider is temporarily unavailable', 503);
    }

    try {
      const redis = getRedis();
      await redis.set(cacheKey, JSON.stringify(items), 'EX', CACHE_TTL_SECONDS);
    } catch {
      // Cache write failure is non-fatal.
    }

    return {
      provider: 'OpenStreetMap',
      cached: false,
      items,
    };
  }
}
