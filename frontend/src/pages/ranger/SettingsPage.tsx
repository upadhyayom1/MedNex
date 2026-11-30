import React, { useState } from 'react';
import { Shield, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { CareGrantScope } from '@/types';
import { TIMEZONES } from '@/constants';
import { StatusBadge } from '@/components/common/StatusBadge';
import { authService, reminderSettingsService } from '@/services/api';
import { toast } from 'sonner';

const ALL_SCOPES: CareGrantScope[] = ['SUMMARY', 'MEDICATIONS', 'SYMPTOMS', 'APPOINTMENTS'];

export const SettingsPage: React.FC = () => {
  const { user, isDemoSession, updateUser } = useAuth();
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
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (!isDemoSession) {
        await authService.updateMe({
          displayName: fullName,
          timezone,
          consentFlags: {
            assistantContextEnabled: aiConsent,
            predictionEnabled: aiConsent,
            analyticsEnabled: true,
          },
        });
        await reminderSettingsService.update({
          leadMinutes,
          quietHoursStart: user?.notificationPreferences.quietHoursStart || '23:00',
          quietHoursEnd: user?.notificationPreferences.quietHoursEnd || '06:30',
          channels: ['IN_APP', 'WEB_PUSH'],
          revealMedicationNameInPush: false,
        });
      }
      updateUser({
        fullName,
        timezone,
        aiConsent,
        notificationPreferences: {
          ...user!.notificationPreferences,
          leadTimeMinutes: leadMinutes,
        },
      });
      toast.success('Profile, reminders, and privacy preferences saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const toggleScope = (grantId: string, current: CareGrantScope[], scope: CareGrantScope) => {
    const next = current.includes(scope)
      ? current.filter((s) => s !== scope)
      : [...current, scope];
    updateCareGrantScopes(grantId, next);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-[#E5E8E8] pb-5">
        <span className="editorial-kicker">Account, Privacy & Consent</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
          Ranger Profile & Care Grants
        </h2>
        <p className="mt-1 text-sm text-[#666666]">
          Manage your profile, reminder timing, AI consent, and exactly what doctors are allowed to view.
        </p>
      </div>

      {/* Account & Reminder Settings */}
      <form onSubmit={handleSaveProfile} className="med-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-4 border-b border-[#E5E8E8] pb-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E4F1F3] border border-[#B6DCE0] font-serif-editorial text-lg font-semibold text-[#07858A]">
            {fullName
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')}
          </div>
          <div>
            <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">{fullName}</h3>
            <p className="text-xs text-[#666666]">
              {user?.email} • <span className="font-semibold text-[#07858A]">{user?.rangerId}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#171717]">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#171717]">IANA Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="block text-xs font-semibold text-[#171717]">
              Reminder Lead Time (minutes before dose)
            </label>
            <select
              value={leadMinutes}
              onChange={(e) => setLeadMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
            >
              <option value={5}>5 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
            </select>
          </div>

          <div className="flex items-end">
            <label className="flex items-center gap-2.5 rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] px-3.5 py-2.5 text-xs font-medium text-[#171717] w-full cursor-pointer">
              <input
                type="checkbox"
                checked={aiConsent}
                onChange={(e) => setAiConsent(e.target.checked)}
                className="h-4 w-4 accent-[#07858A]"
              />
              <span>Allow AI Assistant & Missed-Dose Watch</span>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-[#07858A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#05696D] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Calendar Integration */}
      <section className="med-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold text-[#171717]">
            Calendar Synchronization
          </h3>
          <p className="text-xs text-[#666666]">
            Sync medication schedules and clinician appointments with Google Calendar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setGoogleCalendarConnected(!googleCalendarConnected);
            toast.success(
              googleCalendarConnected ? 'Google Calendar disconnected' : 'Google Calendar connected'
            );
          }}
          className={`rounded-full border px-4 py-2 text-xs font-semibold ${
            googleCalendarConnected
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
              : 'border-[#B6DCE0] bg-[#E4F1F3] text-[#07858A]'
          }`}
        >
          {googleCalendarConnected ? 'Disconnect Google Calendar' : 'Connect Google Calendar'}
        </button>
      </section>

      {/* Doctor Access Permissions (CareGrants) */}
      <section className="med-card-accent rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <UserCheck className="h-5 w-5 text-[#07858A]" />
          <div>
            <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
              Doctor Access Permissions (Care Grants)
            </h3>
            <p className="text-xs text-[#666666]">
              Clinicians can only read the specific categories you actively grant below. Revoking
              takes effect immediately.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {careGrants.map((grant) => (
            <div
              key={grant.id}
              className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#171717]">{grant.doctorName}</p>
                  <p className="text-xs text-[#666666]">{grant.specialization}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={grant.active ? 'Access Active' : 'Revoked'}
                    variant={grant.active ? 'success' : 'danger'}
                  />
                  <button
                    type="button"
                    onClick={() => toggleCareGrant(grant.id)}
                    className="rounded-full border border-[#D1D5DB] bg-white px-3 py-1 text-xs font-semibold text-[#171717] hover:border-[#07858A]"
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
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                        enabled
                          ? 'border-[#07858A] bg-[#E4F1F3] text-[#07858A]'
                          : 'border-[#E5E8E8] bg-white text-[#666666]'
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

      {/* Privacy & Data Export */}
      <section className="med-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-[#15803D] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-serif-editorial text-lg font-semibold text-[#171717]">
              Privacy & Personal Data Export
            </h3>
            <p className="text-xs text-[#666666]">
              Sensitive health records are never placed in URLs and local caches clear on sign-out.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => toast.success('Health data export queued')}
          className="rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#171717] hover:border-[#07858A]"
        >
          Export My Data (JSON)
        </button>
      </section>
    </div>
  );
};
