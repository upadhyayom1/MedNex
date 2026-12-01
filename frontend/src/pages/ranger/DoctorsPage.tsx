import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, CalendarClock, MapPin, Search, Star } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ClinicianCareIllustration } from '@/components/common/EditorialIllustrations';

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
    () => Array.from(new Set(doctors.map((d) => d.location).filter(Boolean))),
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
      <section className="rounded-2xl border border-[#E5E8E8] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="editorial-kicker">Verified Clinician Network</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            Find a Doctor
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            Browse verified clinicians, compare specialties, and schedule telehealth or in-person visits.
          </p>
        </div>
        <ClinicianCareIllustration className="w-24 h-20 shrink-0 hidden sm:block" />
      </section>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666666]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clinician or clinic..."
            className="w-full rounded-full border border-[#D1D5DB] bg-white py-2 pl-9 pr-4 text-sm text-[#171717]"
          />
        </div>
        <select
          value={specialization}
          onChange={(e) => setSpecialization(e.target.value)}
          className="rounded-full border border-[#D1D5DB] bg-white px-4 py-2 text-sm text-[#171717]"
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
          className="rounded-full border border-[#D1D5DB] bg-white px-4 py-2 text-sm text-[#171717]"
        >
          <option value="ALL">All Locations</option>
          {locations.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {/* Clinician Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((doc) => (
          <article key={doc.id} className="med-card rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E4F1F3] border border-[#B6DCE0] font-serif-editorial text-base font-semibold text-[#07858A]">
                    {doc.avatarInitials}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-serif-editorial text-lg font-semibold text-[#171717]">
                        {doc.fullName}
                      </h3>
                      {doc.verified && (
                        <BadgeCheck className="h-4 w-4 text-[#07858A]" aria-label="Verified" />
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#07858A]">{doc.specialization}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#666666]">
                      <MapPin className="h-3 w-3" /> {doc.clinicName}
                      {doc.location ? ` • ${doc.location}` : ''}
                    </p>
                  </div>
                </div>

                <StatusBadge
                  label={doc.verified ? 'Verified' : 'Pending'}
                  variant={doc.verified ? 'success' : 'warning'}
                />
              </div>

              <div className="mt-3 flex items-center gap-4 text-xs text-[#666666]">
                <span className="flex items-center gap-1 font-semibold text-[#B45309]">
                  <Star className="h-3.5 w-3.5 fill-current" /> {doc.rating ?? '—'}
                </span>
                <span>{doc.experienceYears == null ? 'Experience unavailable' : `${doc.experienceYears} years experience`}</span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {doc.availableSlots.slice(0, 3).map((slot) => (
                  <span
                    key={slot}
                    className="rounded-full border border-[#E5E8E8] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#666666]"
                  >
                    {slot}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#E5E8E8] pt-3">
              <Link
                to={`/doctors/${doc.id}`}
                className="rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-4 py-1.5 text-xs font-semibold text-[#171717] hover:border-[#07858A] hover:text-[#07858A]"
              >
                View Profile
              </Link>
              <button
                type="button"
                onClick={() => navigate(`/appointments?new=1&doctorId=${doc.id}`)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#07858A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
              >
                <CalendarClock className="h-3.5 w-3.5" /> Book Visit
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
