import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Hospital as HospitalIcon, LocateFixed, MapPin, Navigation, Phone, Search } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useQuery } from '@tanstack/react-query';
import { hospitalService } from '@/services/api';
import { toast } from 'sonner';

const markerIcon = new L.Icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

function MapCenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => { map.setView(center, map.getZoom()); }, [center, map]);
  return null;
}

export const HospitalsPage: React.FC = () => {
  const { hospitals, refreshNearbyHospitals } = useAppData();
  const { data: sampleHospitals = [] } = useQuery({
    queryKey: ['evaluation-sample-hospitals'],
    queryFn: hospitalService.getSamples,
  });
  const [showSamples, setShowSamples] = useState(false);
  const [search, setSearch] = useState('');
  const [maxDistance, setMaxDistance] = useState<number>(10);
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [center, setCenter] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);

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

  const handleLocate = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.');
      return;
    }
    setShowSamples(false);
    setLocating(true);
    setLocationDenied(false);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setCenter([latitude, longitude]);
        try {
          await refreshNearbyHospitals(latitude, longitude);
          toast.success('Updated nearby facilities for your area');
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Unable to find nearby facilities');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setLocationDenied(true);
        toast.error('Location permission denied.');
      }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E8E8] pb-5">
        <div>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            Nearby Hospitals & Clinics
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            Search OpenStreetMap for hospitals and clinics near your location.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLocate}
          disabled={locating}
          className="inline-flex items-center gap-2 rounded-full border border-[#B6DCE0] bg-[#E4F1F3] px-4 py-2 text-xs font-semibold text-[#07858A] hover:bg-[#07858A] hover:text-white transition-colors shrink-0"
        >
          <LocateFixed className="h-4 w-4" />
          {locating ? 'Locating...' : 'Use My Location'}
        </button>
      </div>

      {locationDenied && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#6B450B]">
          Enable location access in your browser to look up nearby facilities.
        </div>
      )}

      {sampleHospitals.length > 0 && (
        <button type="button" aria-pressed={showSamples} onClick={() => setShowSamples((previous) => !previous)}
          className="rounded-full border border-[#B6DCE0] px-4 py-2 text-xs font-semibold text-[#07858A]">
          {showSamples ? 'Back to nearby search' : 'Show sample facilities'}
        </button>
      )}

      {showSamples ? (
        <section aria-label="Sample facilities" className="space-y-3">
          <p className="text-sm text-[#666666]">Fictional facilities for the evaluation.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {sampleHospitals.map((hospital) => (
              <article key={hospital.id} className="med-card space-y-1 rounded-xl p-4">
                <h3 className="font-semibold">{hospital.name}</h3>
                <p className="text-sm text-[#666666]">{hospital.category}</p>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666666]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search hospitals or street addresses..."
                className="w-full rounded-full border border-[#D1D5DB] bg-white py-2 pl-9 pr-4 text-sm text-[#171717]"
              />
            </div>
            <select
              value={maxDistance}
              onChange={(e) => setMaxDistance(Number(e.target.value))}
              className="rounded-full border border-[#D1D5DB] bg-white px-4 py-2 text-sm text-[#171717]"
            >
              <option value={3}>Within 3 km</option>
              <option value={5}>Within 5 km</option>
              <option value={10}>Within 10 km</option>
            </select>
            <label className="flex items-center gap-2 rounded-full border border-[#D1D5DB] bg-white px-4 py-2 text-xs font-semibold text-[#171717] cursor-pointer">
              <input
                type="checkbox"
                checked={emergencyOnly}
                onChange={(e) => setEmergencyOnly(e.target.checked)}
                className="h-4 w-4 accent-[#07858A]"
              />
              Emergency services listed
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Hospital List */}
            <div className="lg:col-span-2 space-y-3 order-2 lg:order-1">
              {filtered.length === 0 ? (
                <div className="med-card rounded-2xl p-6 text-center text-sm text-[#666666]">
                  {center ? 'No facilities match your current distance or search filters.' : 'Choose Use My Location to search for facilities.'}
                </div>
              ) : (
                filtered.map((h) => (
                  <article key={h.id} className="med-card rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <HospitalIcon className="h-4 w-4 text-[#07858A] shrink-0" />
                        <h3 className="font-serif-editorial text-base font-semibold text-[#171717]">
                          {h.name}
                        </h3>
                      </div>
                      <span className="text-xs font-semibold text-[#07858A] shrink-0">
                        {h.distanceKm} km
                      </span>
                    </div>

                    <p className="flex items-center gap-1.5 text-xs text-[#666666]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" /> {h.address}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <StatusBadge
                        label={h.emergencyAvailable ? 'Emergency services listed' : h.openHours}
                        variant={h.emergencyAvailable ? 'danger' : 'info'}
                      />
                      <div className="flex items-center gap-2">
                        {h.phone && (
                          <a
                            href={`tel:${h.phone}`}
                            className="inline-flex items-center gap-1 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#171717] hover:border-[#07858A]"
                          >
                            <Phone className="h-3 w-3" /> Call
                          </a>
                        )}
                        <a
                          href={`https://www.openstreetmap.org/directions?to=${h.lat}%2C${h.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-[#07858A] px-3 py-1 text-xs font-semibold text-white hover:bg-[#05696D]"
                        >
                          <Navigation className="h-3 w-3" /> Directions
                        </a>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>

            {/* Leaflet Map */}
            <div className="lg:col-span-3 med-card rounded-2xl overflow-hidden h-[420px] lg:h-[540px] order-1 lg:order-2">
              {center ? <MapContainer
                center={center}
                zoom={13}
                scrollWheelZoom={false}
                className="h-full w-full z-10"
              >
                <MapCenter center={center} />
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
              </MapContainer> : <p className="p-6 text-sm text-[#666666]">Use your location to see nearby facilities on the map.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
