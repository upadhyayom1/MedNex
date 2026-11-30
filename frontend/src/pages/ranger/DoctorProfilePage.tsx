import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, CalendarClock, MapPin, Star } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { StatusBadge } from '@/components/common/StatusBadge';

export const DoctorProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { doctors } = useAppData();
  const navigate = useNavigate();

  const doctor = doctors.find((d) => d.id === id);
  if (!doctor) {
    return (
      <div className="med-card rounded-2xl p-8 text-center">
        <p className="text-sm text-[#94A3B8]">Doctor profile not found.</p>
        <Link to="/doctors" className="mt-3 inline-block text-xs text-[#00D4FF] hover:underline">
          ← Back to Find a Doctor
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/doctors"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#00D4FF]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Doctor Directory
      </Link>

      <div className="med-card-accent rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#00D4FF]/15 border border-[#00D4FF]/35 font-display text-xl font-bold text-[#00D4FF]">
              {doctor.avatarInitials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
                  {doctor.fullName}
                </h2>
                {doctor.verified && <BadgeCheck className="h-5 w-5 text-[#00D4FF]" />}
              </div>
              <p className="text-sm text-[#00D4FF]">{doctor.specialization}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[#94A3B8]">
                <MapPin className="h-3.5 w-3.5" /> {doctor.clinicName} • {doctor.location}
              </p>
            </div>
          </div>

          <StatusBadge
            label={doctor.verified ? 'Verified Clinician' : 'Verification Pending'}
            variant={doctor.verified ? 'success' : 'warning'}
          />
        </div>

        <p className="text-sm leading-relaxed text-[#94A3B8]">{doctor.bio}</p>

        <div className="flex flex-wrap items-center gap-6 text-xs text-[#94A3B8]">
          <span className="flex items-center gap-1 text-[#FBBF24] font-semibold">
            <Star className="h-4 w-4 fill-current" /> {doctor.rating} / 5.0 Rating
          </span>
          <span>{doctor.experienceYears} years clinical experience</span>
        </div>

        <div className="border-t border-slate-800 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] mb-3">
            Available Appointment Slots
          </h3>
          <div className="flex flex-wrap gap-2">
            {doctor.availableSlots.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => navigate(`/appointments?new=1&doctorId=${doctor.id}`)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-3.5 py-2 text-xs font-mono text-[#00D4FF] hover:bg-[#00D4FF]/20"
              >
                <CalendarClock className="h-3.5 w-3.5" /> {slot}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
