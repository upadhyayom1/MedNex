import React, { useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import { Hospital as HospitalIcon, MapPin, Navigation, Phone, Search } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { StatusBadge } from '@/components/common/StatusBadge';

// Fix default Leaflet marker icon paths in Vite
const markerIcon = new L.Icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

export const HospitalsPage: React.FC = () => {
  const { hospitals } = useAppData();
  const [search, setSearch] = useState('');
  const [maxDistance, setMaxDistance] = useState<number>(10);
  const [emergencyOnly, setEmergencyOnly] = useState(false);

  const filtered = useMemo(() => {
    return hospitals.filter((h) => {
      const matchSearch =
        h.name.toLowerCase().includes(search.toLowerCase()) ||
        h.address.toLowerCase().includes(search.toLowerCase());
      const matchDist = h.distanceKm <= maxDistance;
      const matchEmergency = !emergencyOnly || h.emergencyAvailable;
      return matchSearch && matchDist && matchEmergency;
    });
  }, [hospitals, search, maxDistance, emergencyOnly]);

  const center: [number, number] = [28.6139, 77.209];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Nearby Hospitals</h2>
        <p className="text-sm text-[#94A3B8]">
          Interactive OpenStreetMap locator for emergency centers and verified clinics.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hospitals or sectors..."
            className="w-full rounded-xl border border-slate-800 bg-[#101827] py-2 pl-9 pr-3 text-sm text-[#F8FAFC]"
          />
        </div>
        <select
          value={maxDistance}
          onChange={(e) => setMaxDistance(Number(e.target.value))}
          className="rounded-xl border border-slate-800 bg-[#101827] px-3 py-2 text-sm text-[#F8FAFC]"
        >
          <option value={3}>Within 3 km</option>
          <option value={5}>Within 5 km</option>
          <option value={10}>Within 10 km</option>
        </select>
        <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#101827] px-3.5 py-2 text-xs text-[#F8FAFC] cursor-pointer">
          <input
            type="checkbox"
            checked={emergencyOnly}
            onChange={(e) => setEmergencyOnly(e.target.checked)}
            className="h-4 w-4 rounded"
          />
          24/7 Emergency Only
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Hospital List */}
        <div className="lg:col-span-2 space-y-3 order-2 lg:order-1">
          {filtered.length === 0 ? (
            <div className="med-card rounded-2xl p-6 text-center text-sm text-[#94A3B8]">
              No hospitals match your current distance or search filters.
            </div>
          ) : (
            filtered.map((h) => (
              <div key={h.id} className="med-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <HospitalIcon className="h-4 w-4 text-[#00D4FF] shrink-0" />
                    <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                      {h.name}
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-[#00D4FF] shrink-0">
                    {h.distanceKm} km
                  </span>
                </div>

                <p className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" /> {h.address}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <StatusBadge
                    label={h.emergencyAvailable ? '24/7 Emergency' : h.openHours}
                    variant={h.emergencyAvailable ? 'danger' : 'info'}
                  />
                  <div className="flex items-center gap-2">
                    {h.phone && (
                      <a
                        href={`tel:${h.phone}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
                      >
                        <Phone className="h-3 w-3" /> Call
                      </a>
                    )}
                    <a
                      href={`https://www.openstreetmap.org/directions?to=${h.lat}%2C${h.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#00D4FF]/15 border border-[#00D4FF]/35 px-2.5 py-1 text-xs font-medium text-[#00D4FF]"
                    >
                      <Navigation className="h-3 w-3" /> Directions
                    </a>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Leaflet Map */}
        <div className="lg:col-span-3 med-card-accent rounded-2xl overflow-hidden h-[420px] lg:h-[540px] order-1 lg:order-2">
          <MapContainer
            center={center}
            zoom={13}
            scrollWheelZoom={false}
            className="h-full w-full z-10"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url={
                import.meta.env.VITE_MAP_TILE_URL ||
                'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
              }
            />
            {filtered.map((h) => (
              <Marker key={h.id} position={[h.lat, h.lng]} icon={markerIcon}>
                <Popup>
                  <div className="text-xs space-y-1">
                    <p className="font-semibold">{h.name}</p>
                    <p>{h.address}</p>
                    <p>{h.distanceKm} km away</p>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>
    </div>
  );
};
