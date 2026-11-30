import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, Clock, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ClinicianCareIllustration } from '@/components/common/EditorialIllustrations';
import { formatInTimezone } from '@/utils/date';

export const DoctorDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { appointments, assignedRangers, updateAppointmentStatus } = useAppData();

  const pending = appointments.filter((a) => a.status === 'PENDING');
  const confirmed = appointments.filter((a) => a.status === 'CONFIRMED');

  return (
    <div className="space-y-6">
      <section className="med-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="editorial-kicker">Clinician Workspace • {user?.rangerId}</span>
          <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            {user?.fullName}
          </h2>
          <p className="text-sm text-[#666666]">
            Patient views are scoped strictly to Rangers who have granted active Care Grant permissions.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <ClinicianCareIllustration className="w-20 h-16 hidden md:block" />
          <StatusBadge
            label={user?.doctorVerified === false ? 'Pending Verification' : 'Verified Clinician'}
            variant={user?.doctorVerified === false ? 'warning' : 'success'}
            icon={user?.doctorVerified === false ? 'warning' : 'check'}
          />
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Shared Rangers" value={assignedRangers.length} subtext="Active Care Grants" icon={Users} accent="cyan" />
        <StatCard label="Confirmed Visits" value={confirmed.length} subtext="Upcoming schedule" icon={CalendarClock} accent="blue" />
        <StatCard label="Pending Requests" value={pending.length} subtext="Awaiting confirmation" icon={Clock} accent="warning" />
        <StatCard label="Verification" value={user?.doctorVerified === false ? 'Pending' : 'Verified'} subtext="Directory status" icon={ShieldCheck} accent="success" />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="med-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E8E8] pb-3">
            <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
              Pending Appointment Requests
            </h3>
            <Link to="/doctor/appointments" className="text-xs font-semibold text-[#07858A] hover:underline">
              Manage All →
            </Link>
          </div>
          {pending.length === 0 ? (
            <p className="text-xs text-[#666666]">No pending appointment requests.</p>
          ) : (
            pending.map((apt) => (
              <div
                key={apt.id}
                className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#171717]">
                    {apt.rangerName || 'Ranger Member'}
                  </p>
                  <p className="text-xs text-[#666666]">{apt.reason}</p>
                  <p className="mt-1 text-xs font-semibold text-[#07858A]">
                    {formatInTimezone(apt.dateTime)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateAppointmentStatus(apt.id, 'CONFIRMED')}
                  className="inline-flex items-center gap-1 rounded-full bg-[#07858A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                </button>
              </div>
            ))
          )}
        </section>

        <section className="med-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E8E8] pb-3">
            <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
              Shared Ranger Records
            </h3>
            <Link to="/doctor/rangers" className="text-xs font-semibold text-[#07858A] hover:underline">
              Open Workspace →
            </Link>
          </div>
          {assignedRangers.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-[#171717]">{r.fullName}</p>
                <p className="text-xs text-[#666666]">
                  Granted Scopes: <span className="font-semibold text-[#07858A]">{r.scopes.join(', ')}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="font-serif-editorial text-lg font-semibold text-[#15803D]">
                  {r.adherenceRate}%
                </p>
                <p className="text-[11px] text-[#666666]">Adherence</p>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
