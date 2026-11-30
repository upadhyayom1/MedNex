import React, { useState } from 'react';
import { Shield, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { CareGrantScope } from '@/types';
import { TIMEZONES } from '@/constants';
import { StatusBadge } from '@/components/common/StatusBadge';
import { toast } from 'sonner';

const ALL_SCOPES: CareGrantScope[] = ['SUMMARY', 'MEDICATIONS', 'SYMPTOMS', 'APPOINTMENTS'];

export const SettingsPage: React.FC = () => {
  const { user, updateUser } = useAuth();
  const {
    careGrants,
    toggleCareGrant,
    updateCareGrantScopes,
    googleCalendarConnected,
    setGoogleCalendarConnected,
  } = useAppData();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [timezone, setTimezone] = useState(user?.timezone || 'Asia/Kolkata');
  const [leadMinutes, setLeadMinutes] = useState(
    user?.notificationPreferences.leadTimeMinutes || 15
  );
  const [aiConsent, setAiConsent] = useState(user?.aiConsent ?? true);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateUser({
      fullName,
      timezone,
      aiConsent,
      notificationPreferences: {
        ...user!.notificationPreferences,
        leadTimeMinutes: leadMinutes,
      },
    });
    toast.success('Ranger profile & preferences updated');
  };

  const toggleScope = (grantId: string, current: CareGrantScope[], scope: CareGrantScope) => {
    const next = current.includes(scope)
      ? current.filter((s) => s !== scope)
      : [...current, scope];
    updateCareGrantScopes(grantId, next);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
          Ranger Profile & Settings
        </h2>
        <p className="text-sm text-[#94A3B8]">
          Manage account identity, reminder timing, AI consent, and Doctor CareGrant permissions.
        </p>
      </div>

      {/* A. Account & C. Reminder Settings */}
      <form onSubmit={handleSaveProfile} className="med-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-4 border-b border-slate-800 pb-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#00D4FF]/15 border border-[#00D4FF]/35 font-display text-lg font-bold text-[#00D4FF]">
            {fullName
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')}
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">{fullName}</h3>
            <p className="text-xs text-[#94A3B8]">
              {user?.email} • <span className="font-mono text-[#00D4FF]">{user?.rangerId}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8]">Ranger Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8]">IANA Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8]">
              Reminder Lead Time (minutes before scheduled dose)
            </label>
            <select
              value={leadMinutes}
              onChange={(e) => setLeadMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              <option value={5}>5 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
            </select>
          </div>

          <div className="flex items-end">
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0B1220] px-3.5 py-2.5 text-xs text-[#F8FAFC] w-full cursor-pointer">
              <input
                type="checkbox"
                checked={aiConsent}
                onChange={(e) => setAiConsent(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Enable AI Health Assistant & Missed-Dose Prediction</span>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-5 py-2 text-xs font-semibold text-[#080D18]"
          >
            Save Preferences
          </button>
        </div>
      </form>

      {/* E. Calendar Integration */}
      <section className="med-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
            Calendar Integrations
          </h3>
          <p className="text-xs text-[#94A3B8]">
            Synchronize Power Capsule schedules and clinical appointments with Google Calendar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setGoogleCalendarConnected(!googleCalendarConnected);
            toast.success(
              googleCalendarConnected
                ? 'Google Calendar disconnected'
                : 'Google Calendar connected'
            );
          }}
          className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
            googleCalendarConnected
              ? 'border-[#EF4444]/35 bg-[#EF4444]/10 text-[#F87171]'
              : 'border-[#00D4FF]/35 bg-[#00D4FF]/15 text-[#00D4FF]'
          }`}
        >
          {googleCalendarConnected ? 'Disconnect Google Calendar' : 'Connect Google Calendar'}
        </button>
      </section>

      {/* G. Doctor Access Permissions (CareGrants) */}
      <section className="med-card-accent rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-[#00D4FF]" />
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Doctor Access Permissions (CareGrants)
            </h3>
            <p className="text-xs text-[#94A3B8]">
              Doctors can only view clinical data for scopes you explicitly authorize below.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {careGrants.map((grant) => (
            <div
              key={grant.id}
              className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#F8FAFC]">{grant.doctorName}</p>
                  <p className="text-xs text-[#94A3B8]">{grant.specialization}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={grant.active ? 'Access Active' : 'Revoked'}
                    variant={grant.active ? 'success' : 'danger'}
                  />
                  <button
                    type="button"
                    onClick={() => toggleCareGrant(grant.id)}
                    className="rounded-lg border border-slate-700 px-3 py-1 text-xs font-medium text-[#F8FAFC] hover:border-[#00D4FF]/50"
                  >
                    {grant.active ? 'Revoke All' : 'Restore'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {ALL_SCOPES.map((scope) => {
                  const enabled = grant.active && grant.scopes.includes(scope);
                  return (
                    <button
                      key={scope}
                      type="button"
                      onClick={() => toggleScope(grant.id, grant.scopes, scope)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono ${
                        enabled
                          ? 'border-[#00D4FF]/40 bg-[#00D4FF]/15 text-[#00D4FF]'
                          : 'border-slate-800 bg-slate-900 text-[#64748B]'
                      }`}
                    >
                      {scope}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* B. Security & H. Privacy */}
      <section className="med-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-[#22C55E] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Security, Sessions & Data Export
            </h3>
            <p className="text-xs text-[#94A3B8]">
              Tokens are isolated from URLs and sensitive caches clear automatically on logout.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => toast.success('Encrypted health data export queued')}
          className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#00D4FF]/50"
        >
          Export My Data (JSON)
        </button>
      </section>
    </div>
  );
};
