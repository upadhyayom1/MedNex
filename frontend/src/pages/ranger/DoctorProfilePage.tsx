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
        <p className="text-sm text-[#415953]">Doctor profile not found.</p>
        <Link to="/doctors" className="mt-3 inline-block text-xs font-semibold text-[#0E7C7B] hover:underline">
          ← Back to Find a Doctor
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Link
        to="/doctors"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7C7B] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Doctor Directory
      </Link>

      <article className="med-card rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E0D5] pb-5">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E8F3F2] border border-[#B7D9D7] font-serif-editorial text-xl font-semibold text-[#0E7C7B]">
              {doctor.avatarInitials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
                  {doctor.fullName}
                </h2>
                {doctor.verified && <BadgeCheck className="h-5 w-5 text-[#0E7C7B]" />}
              </div>
              <p className="text-sm font-semibold text-[#0E7C7B]">{doctor.specialization}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[#415953]">
                <MapPin className="h-3.5 w-3.5" /> {doctor.clinicName}
                {doctor.location ? ` • ${doctor.location}` : ''}
              </p>
            </div>
          </div>

          <StatusBadge
            label={doctor.verified ? 'Verified Clinician' : 'Verification Pending'}
            variant={doctor.verified ? 'success' : 'warning'}
          />
        </div>

        <p className="text-sm sm:text-base leading-relaxed text-[#415953]">{doctor.bio}</p>

        <div className="flex flex-wrap items-center gap-6 text-xs text-[#415953]">
          <span className="flex items-center gap-1 text-[#9A6314] font-semibold">
            <Star className="h-4 w-4 fill-current" /> {doctor.rating} / 5.0 Rating
          </span>
          <span>{doctor.experienceYears} years clinical experience</span>
        </div>

        <div className="border-t border-[#E5E0D5] pt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#6A7F79] mb-3">
            Available Consultation Windows
          </h3>
          <div className="flex flex-wrap gap-2">
            {doctor.availableSlots.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => navigate(`/appointments?new=1&doctorId=${doctor.id}`)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#B7D9D7] bg-[#E8F3F2] px-4 py-2 text-xs font-semibold text-[#0E7C7B] hover:bg-[#0E7C7B] hover:text-white transition-colors"
              >
                <CalendarClock className="h-3.5 w-3.5" /> {slot}
              </button>
            ))}
          </div>
        </div>
      </article>
    </div>
  );
};
