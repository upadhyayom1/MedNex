import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, CalendarClock, MapPin, Search, Star } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { StatusBadge } from '@/components/common/StatusBadge';

export const DoctorsPage: React.FC = () => {
  const { doctors } = useAppData();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [specialization, setSpecialization] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');

  const specializations = useMemo(
    () => Array.from(new Set(doctors.map((d) => d.specialization))),
    [doctors]
  );
  const locations = useMemo(
    () => Array.from(new Set(doctors.map((d) => d.location))),
    [doctors]
  );

  const filtered = useMemo(() => {
    return doctors.filter((d) => {
      const matchQ =
        d.fullName.toLowerCase().includes(query.toLowerCase()) ||
        d.clinicName.toLowerCase().includes(query.toLowerCase());
      const matchSpec = specialization === 'ALL' || d.specialization === specialization;
      const matchLoc = locationFilter === 'ALL' || d.location === locationFilter;
      return matchQ && matchSpec && matchLoc;
    });
  }, [doctors, query, specialization, locationFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Find a Doctor</h2>
        <p className="text-sm text-[#94A3B8]">
          Discover verified clinicians, inspect available slots, and book consultations.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search doctor or clinic..."
            className="w-full rounded-xl border border-slate-800 bg-[#101827] py-2 pl-9 pr-3 text-sm text-[#F8FAFC]"
          />
        </div>
        <select
          value={specialization}
          onChange={(e) => setSpecialization(e.target.value)}
          className="rounded-xl border border-slate-800 bg-[#101827] px-3 py-2 text-sm text-[#F8FAFC]"
        >
          <option value="ALL">All Specializations</option>
          {specializations.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          className="rounded-xl border border-slate-800 bg-[#101827] px-3 py-2 text-sm text-[#F8FAFC]"
        >
          <option value="ALL">All Locations</option>
          {locations.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {/* Doctor Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((doc) => (
          <div key={doc.id} className="med-card rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00D4FF]/20 to-[#3478F6]/20 border border-[#00D4FF]/35 font-display text-sm font-bold text-[#00D4FF]">
                    {doc.avatarInitials}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                        {doc.fullName}
                      </h3>
                      {doc.verified && (
                        <BadgeCheck className="h-4 w-4 text-[#00D4FF]" aria-label="Verified" />
                      )}
                    </div>
                    <p className="text-xs text-[#00D4FF]">{doc.specialization}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#94A3B8]">
                      <MapPin className="h-3 w-3" /> {doc.clinicName} • {doc.location}
                    </p>
                  </div>
                </div>

                <StatusBadge
                  label={doc.verified ? 'Verified' : 'Pending'}
                  variant={doc.verified ? 'success' : 'warning'}
                />
              </div>

              <div className="mt-3 flex items-center gap-4 text-xs text-[#94A3B8]">
                <span className="flex items-center gap-1 text-[#FBBF24]">
                  <Star className="h-3.5 w-3.5 fill-current" /> {doc.rating}
                </span>
                <span>{doc.experienceYears} yrs experience</span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {doc.availableSlots.slice(0, 3).map((slot) => (
                  <span
                    key={slot}
                    className="rounded-lg border border-slate-800 bg-[#0B1220] px-2.5 py-1 text-[11px] font-mono text-[#94A3B8]"
                  >
                    {slot}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
              <Link
                to={`/doctors/${doc.id}`}
                className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#00D4FF]/50"
              >
                View Profile
              </Link>
              <button
                type="button"
                onClick={() => navigate(`/appointments?new=1&doctorId=${doc.id}`)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-4 py-2 text-xs font-semibold text-[#080D18]"
              >
                <CalendarClock className="h-3.5 w-3.5" /> Book Appointment
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
