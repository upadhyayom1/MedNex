import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, Clock } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { NotificationCategory } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatInTimezone } from '@/utils/date';
import { Link } from 'react-router-dom';

export const NotificationsPage: React.FC = () => {
  const {
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    snoozeNotification,
  } = useAppData();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | NotificationCategory>('ALL');

  const filtered = useMemo(() => {
    if (filter === 'ALL') return notifications;
    if (filter === 'UNREAD') return notifications.filter((n) => !n.read);
    return notifications.filter((n) => n.category === filter);
  }, [notifications, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Notifications Center</h2>
          <p className="text-sm text-[#94A3B8]">
            Dose reminders, high-risk prediction alerts, appointment updates, and insights.
          </p>
        </div>
        <button
          type="button"
          onClick={markAllNotificationsRead}
          className="inline-flex items-center gap-2 rounded-xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-4 py-2 text-xs font-semibold text-[#00D4FF]"
        >
          <CheckCheck className="h-4 w-4" /> Mark All as Read
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'ALL', label: 'All' },
            { key: 'UNREAD', label: 'Unread' },
            { key: 'UPCOMING_DOSE', label: 'Upcoming Doses' },
            { key: 'HIGH_RISK_PREDICTION', label: 'High-Risk Alerts' },
            { key: 'APPOINTMENT_UPDATE', label: 'Appointments' },
            { key: 'HEALTH_INSIGHT', label: 'Insights' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              filter === item.key
                ? 'border-[#00D4FF]/40 bg-[#00D4FF]/15 text-[#00D4FF]'
                : 'border-slate-800 bg-[#101827] text-[#94A3B8]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((n) => (
          <div
            key={n.id}
            className={`med-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              !n.read ? 'border-[#00D4FF]/35' : 'opacity-80'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  n.category === 'HIGH_RISK_PREDICTION'
                    ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FBBF24]'
                    : 'border-[#00D4FF]/30 bg-[#00D4FF]/10 text-[#00D4FF]'
                }`}
              >
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">{n.title}</h3>
                  {!n.read && <StatusBadge label="Unread" variant="cyan" />}
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">{n.message}</p>
                <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                  {formatInTimezone(n.timestamp)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {n.snoozable && (
                <button
                  type="button"
                  onClick={() => snoozeNotification(n.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  <Clock className="h-3.5 w-3.5" /> Snooze
                </button>
              )}
              {!n.read && (
                <button
                  type="button"
                  onClick={() => markNotificationRead(n.id)}
                  className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-[#F8FAFC] hover:border-[#00D4FF]/40"
                >
                  Mark Read
                </button>
              )}
              {n.actionUrl && (
                <Link
                  to={n.actionUrl}
                  className="rounded-lg bg-[#00D4FF]/15 border border-[#00D4FF]/35 px-3 py-1.5 text-xs font-semibold text-[#00D4FF]"
                >
                  Open
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
