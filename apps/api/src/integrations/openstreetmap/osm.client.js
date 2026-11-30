import { env } from '../../config/env.js';

export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6_371_000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function formatOsmAddress(tags = {}) {
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] ?? tags['addr:neighbourhood'],
    tags['addr:city'] ?? tags['addr:town'],
    tags['addr:postcode'],
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : tags['addr:full'] ?? null;
}

export class OpenStreetMapClient {
  constructor(options = {}) {
    this.providerUrl = options.providerUrl ?? env.OSM_PROVIDER_URL;
    this.userAgent = options.userAgent ?? env.OSM_USER_AGENT;
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async findNearbyHospitals({ lat, lon, radiusMeters, limit }) {
    const query = `[out:json][timeout:10];(node["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lon});way["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lon}););out center ${Math.min(limit * 2, 100)};`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(this.providerUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'user-agent': this.userAgent,
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`OSM provider HTTP ${response.status}`);
      }

      const json = await response.json();
      const elements = Array.isArray(json?.elements) ? json.elements : [];

      return elements
        .map((el) => {
          const elLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
          const elLon = typeof el.lon === 'number' ? el.lon : el.center?.lon;
          if (typeof elLat !== 'number' || typeof elLon !== 'number') {
            return null;
          }
          const tags = el.tags ?? {};
          return {
            externalId: `osm:${el.type}:${el.id}`,
            name: tags.name ?? 'Unnamed Medical Facility',
            category: tags.amenity ?? 'hospital',
            address: formatOsmAddress(tags),
            phone: tags.phone ?? tags['contact:phone'] ?? null,
            emergency: tags.emergency === 'yes',
            lat: elLat,
            lon: elLon,
            distanceMeters: haversineDistanceMeters(lat, lon, elLat, elLon),
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.distanceMeters - b.distanceMeters)
        .slice(0, limit);
    } finally {
      clearTimeout(timer);
    }
  }
}
