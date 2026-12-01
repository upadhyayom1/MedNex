import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { doctorService } from '@/services/api';
import { formatInTimezone } from '@/utils/date';
import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, CalendarClock, MapPin, Star } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { StatusBadge } from '@/components/common/StatusBadge';

export const DoctorProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { doctors, isHydrating } = useAppData();
  const { user, isDemoSession } = useAuth();
  const { data: slots = [], isPending, isError } = useQuery({
    queryKey: ['doctor-profile-slots', user?.id, id],
    enabled: Boolean(id && !isDemoSession),
    queryFn: () => doctorService.getSlots(id!),
  });
  const navigate = useNavigate();

  const doctor = doctors.find((d) => d.id === id);
  if (!doctor) {
    return (
      <div className="med-card rounded-2xl p-8 text-center">
        <p className="text-sm text-[#666666]">{isHydrating ? 'Loading clinician…' : 'Doctor profile not found.'}</p>
        <Link to="/doctors" className="mt-3 inline-block text-xs font-semibold text-[#07858A] hover:underline">
          ← Back to Find a Doctor
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Link
        to="/doctors"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07858A] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Doctor Directory
      </Link>

      <article className="med-card rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E8E8] pb-5">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E4F1F3] border border-[#B6DCE0] font-serif-editorial text-xl font-semibold text-[#07858A]">
              {doctor.avatarInitials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
                  {doctor.fullName}
                </h2>
                {doctor.verified && <BadgeCheck className="h-5 w-5 text-[#07858A]" />}
              </div>
              <p className="text-sm font-semibold text-[#07858A]">{doctor.specialization}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[#666666]">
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

        <p className="text-sm sm:text-base leading-relaxed text-[#666666]">{doctor.bio}</p>

        <div className="flex flex-wrap items-center gap-6 text-xs text-[#666666]">
          <span className="flex items-center gap-1 text-[#B45309] font-semibold">
            <Star className="h-4 w-4 fill-current" /> {doctor.rating == null ? 'Rating unavailable' : `${doctor.rating} / 5.0 Rating`}
          </span>
          <span>{doctor.experienceYears == null ? 'Experience unavailable' : `${doctor.experienceYears} years clinical experience`}</span>
        </div>

        <div className="border-t border-[#E5E8E8] pt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#666666] mb-3">
            Available Consultation Windows
          </h3>
          <div className="flex flex-wrap gap-2">
            {!isDemoSession && !slots.length && (
              <p className="text-xs text-[#666666]">{isPending ? 'Loading availability…' : isError ? 'Availability unavailable.' : 'No consultations available this week.'}</p>
            )}
            {(isDemoSession ? doctor.availableSlots : slots.slice(0, 12).map((slot) => slot.startAt)).map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => navigate(`/appointments?new=1&doctorId=${doctor.id}&slot=${encodeURIComponent(slot)}`)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#B6DCE0] bg-[#E4F1F3] px-4 py-2 text-xs font-semibold text-[#07858A] hover:bg-[#07858A] hover:text-white transition-colors"
              >
                <CalendarClock className="h-3.5 w-3.5" /> {isDemoSession ? slot : formatInTimezone(slot, user?.timezone)}
              </button>
            ))}
          </div>
        </div>
      </article>
    </div>
  );
};
