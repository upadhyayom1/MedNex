import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarClock,
  CheckCircle2,
  HeartPulse,
  Search,
  SkipForward,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { TimelineEvent } from '@/types';
import { formatInTimezone } from '@/utils/date';
import { Modal } from '@/components/common/Modal';

const TYPE_META: Record<
  TimelineEvent['type'],
  { label: string; color: string; icon: React.ComponentType<{ className?: string }> }
> = {
  DOSE_TAKEN: { label: 'Dose Taken', color: 'text-[#15803D] border-[#BBF7D0] bg-[#ECFDF5]', icon: CheckCircle2 },
  DOSE_MISSED: { label: 'Missed Dose', color: 'text-[#B91C1C] border-[#FECACA] bg-[#FEF2F2]', icon: AlertTriangle },
  DOSE_SKIPPED: { label: 'Skipped Dose', color: 'text-[#666666] border-[#DFDAD0] bg-[#F7F9F9]', icon: SkipForward },
  SYMPTOM_LOGGED: { label: 'Symptom', color: 'text-[#B45309] border-[#FDE68A] bg-[#FFFBEB]', icon: HeartPulse },
  SYMPTOM_ASSESSED: { label: 'Assessment', color: 'text-[#B45309] border-[#FDE68A] bg-[#FFFBEB]', icon: Activity },
  APPOINTMENT: { label: 'Appointment', color: 'text-[#07858A] border-[#B6DCE0] bg-[#E4F1F3]', icon: CalendarClock },
  REMINDER_ALERT: { label: 'Reminder Alert', color: 'text-[#07858A] border-[#B6DCE0] bg-[#E4F1F3]', icon: Bell },
  WEEKLY_REPORT: { label: 'Weekly Report', color: 'text-[#15803D] border-[#BBF7D0] bg-[#ECFDF5]', icon: BarChart3 },
};

export const TimelinePage: React.FC = () => {
  const { timeline } = useAppData();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('ALL');
  const [selected, setSelected] = useState<TimelineEvent | null>(null);

  const filtered = useMemo(() => {
    return timeline.filter((ev) => {
      const matchCat = category === 'ALL' || ev.type === category;
      const matchQuery =
        ev.title.toLowerCase().includes(search.toLowerCase()) ||
        ev.description.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchQuery;
    });
  }, [timeline, category, search]);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-[#E5E8E8] pb-5">
        <span className="editorial-kicker">Chronological Journal</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
          Health Activity Timeline
        </h2>
        <p className="mt-1 text-sm text-[#666666]">
          A complete record of doses, self-reported symptoms, clinician visits, and weekly reports.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666666]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your health timeline..."
            className="w-full rounded-full border border-[#D1D5DB] bg-white py-2 pl-9 pr-4 text-sm text-[#171717] focus:border-[#07858A]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by event category"
          className="rounded-full border border-[#D1D5DB] bg-white px-4 py-2 text-sm text-[#171717]"
        >
          <option value="ALL">All Categories</option>
          {Object.entries(TYPE_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
      </div>

      <div className="relative space-y-4 pl-7 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-[#E5E8E8]">
        {filtered.map((ev) => {
          const meta = TYPE_META[ev.type] || TYPE_META.REMINDER_ALERT;
          const Icon = meta.icon;
          return (
            <button
              key={ev.id}
              type="button"
              onClick={() => setSelected(ev)}
              className="relative w-full text-left med-card rounded-2xl p-4 hover:border-[#07858A]/50 transition-colors"
            >
              <span
                className={`absolute -left-7 top-4 flex h-6 w-6 items-center justify-center rounded-full border ${meta.color}`}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-serif-editorial text-base font-semibold text-[#171717]">
                  {ev.title}
                </span>
                <span className="text-xs font-medium text-[#666666]">
                  {formatInTimezone(ev.timestamp)}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#666666]">{ev.description}</p>
            </button>
          );
        })}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || 'Event Details'}
        subtitle={selected ? formatInTimezone(selected.timestamp) : undefined}
      >
        {selected && (
          <div className="space-y-3 text-sm text-[#666666]">
            <p>{selected.description}</p>
            <div className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-3 text-xs font-semibold text-[#07858A]">
              Event Category: {selected.type.replace('_', ' ')}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
