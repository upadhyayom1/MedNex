import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, Clock } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { NotificationCategory } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatInTimezone } from '@/utils/date';
import { Link } from 'react-router-dom';

export const NotificationsPage: React.FC = () => {
  const { notifications, markNotificationRead, markAllNotificationsRead, snoozeNotification } =
    useAppData();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | NotificationCategory>('ALL');

  const filtered = useMemo(() => {
    if (filter === 'ALL') return notifications;
    if (filter === 'UNREAD') return notifications.filter((n) => !n.read);
    return notifications.filter((n) => n.category === filter);
  }, [notifications, filter]);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E8E8] pb-5">
        <div>
          <span className="editorial-kicker">Alerts & Reminders</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            Notifications Center
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            Stay informed on upcoming doses, high-risk windows, appointment updates, and weekly insights.
          </p>
        </div>
        <button
          type="button"
          onClick={markAllNotificationsRead}
          className="inline-flex items-center gap-2 rounded-full border border-[#B6DCE0] bg-[#E4F1F3] px-4 py-2 text-xs font-semibold text-[#07858A] hover:bg-[#07858A] hover:text-white transition-colors shrink-0"
        >
          <CheckCheck className="h-4 w-4" /> Mark All Read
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
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              filter === item.key
                ? 'border-[#07858A] bg-[#E4F1F3] text-[#07858A]'
                : 'border-[#E5E8E8] bg-white text-[#666666]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((n) => (
          <article
            key={n.id}
            className={`med-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              !n.read ? 'border-[#07858A]/50' : 'opacity-85'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  n.category === 'HIGH_RISK_PREDICTION'
                    ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                    : 'border-[#B6DCE0] bg-[#E4F1F3] text-[#07858A]'
                }`}
              >
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#171717]">{n.title}</h3>
                  {!n.read && <StatusBadge label="Unread" variant="cyan" />}
                </div>
                <p className="mt-1 text-xs text-[#666666]">{n.message}</p>
                <p className="mt-1 text-[11px] text-[#666666]">
                  {formatInTimezone(n.timestamp)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {n.snoozable && (
                <button
                  type="button"
                  onClick={() => snoozeNotification(n.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#666666] hover:text-[#171717]"
                >
                  <Clock className="h-3.5 w-3.5" /> Snooze
                </button>
              )}
              {!n.read && (
                <button
                  type="button"
                  onClick={() => markNotificationRead(n.id)}
                  className="rounded-full border border-[#D1D5DB] px-3 py-1.5 text-xs font-semibold text-[#171717] hover:border-[#07858A]"
                >
                  Mark Read
                </button>
              )}
              {n.actionUrl && (
                <Link
                  to={n.actionUrl}
                  className="rounded-full bg-[#07858A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
                >
                  Open
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
