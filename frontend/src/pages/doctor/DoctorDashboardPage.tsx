import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, Clock, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatInTimezone } from '@/utils/date';

export const DoctorDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { appointments, assignedRangers, updateAppointmentStatus } = useAppData();

  const pending = appointments.filter((a) => a.status === 'PENDING');
  const confirmed = appointments.filter((a) => a.status === 'CONFIRMED');

  return (
    <div className="space-y-6">
      <section className="med-card-accent rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="font-mono text-xs text-[#00D4FF]">{user?.rangerId}</span>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
            {user?.fullName} — Clinical Workspace
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Access is scoped strictly to Rangers who have granted active CareGrant permissions.
          </p>
        </div>
        <StatusBadge label="Verified Clinician" variant="success" icon="check" />
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Assigned Rangers" value={assignedRangers.length} subtext="Active CareGrants" icon={Users} accent="cyan" />
        <StatCard label="Confirmed Visits" value={confirmed.length} subtext="Upcoming schedule" icon={CalendarClock} accent="blue" />
        <StatCard label="Pending Requests" value={pending.length} subtext="Awaiting confirmation" icon={Clock} accent="warning" />
        <StatCard label="Account Status" value="Verified" subtext="Clinical privileges active" icon={ShieldCheck} accent="success" />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="med-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Pending Appointment Requests
            </h3>
            <Link to="/doctor/appointments" className="text-xs text-[#00D4FF] hover:underline">
              Manage All →
            </Link>
          </div>
          {pending.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">No pending appointment requests.</p>
          ) : (
            pending.map((apt) => (
              <div
                key={apt.id}
                className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#F8FAFC]">
                    {apt.rangerName || 'Ranger Unit'}
                  </p>
                  <p className="text-xs text-[#94A3B8]">{apt.reason}</p>
                  <p className="mt-1 font-mono text-xs text-[#00D4FF]">
                    {formatInTimezone(apt.dateTime)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => updateAppointmentStatus(apt.id, 'CONFIRMED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#22C55E]/20 border border-[#22C55E]/40 px-3 py-1.5 text-xs font-semibold text-[#4ADE80]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="med-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Assigned Rangers (CareGrant Scoped)
            </h3>
            <Link to="/doctor/rangers" className="text-xs text-[#00D4FF] hover:underline">
              View Details →
            </Link>
          </div>
          {assignedRangers.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-[#F8FAFC]">{r.fullName}</p>
                <p className="text-xs font-mono text-[#94A3B8]">
                  Scopes: {r.scopes.join(', ')}
                </p>
              </div>
              <div className="text-right">
                <p className="font-display text-sm font-bold text-[#00D4FF]">
                  {r.adherenceRate}%
                </p>
                <p className="text-[11px] text-[#94A3B8]">Adherence</p>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
