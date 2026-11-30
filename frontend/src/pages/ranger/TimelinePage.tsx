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
  DOSE_TAKEN: { label: 'Dose Taken', color: 'text-[#4ADE80] border-[#22C55E]/35 bg-[#22C55E]/10', icon: CheckCircle2 },
  DOSE_MISSED: { label: 'Missed Dose', color: 'text-[#F87171] border-[#EF4444]/35 bg-[#EF4444]/10', icon: AlertTriangle },
  DOSE_SKIPPED: { label: 'Skipped Dose', color: 'text-[#94A3B8] border-slate-700 bg-slate-800', icon: SkipForward },
  SYMPTOM_LOGGED: { label: 'Symptom', color: 'text-[#FBBF24] border-[#F59E0B]/35 bg-[#F59E0B]/10', icon: HeartPulse },
  SYMPTOM_ASSESSED: { label: 'Assessment', color: 'text-[#FBBF24] border-[#F59E0B]/35 bg-[#F59E0B]/10', icon: Activity },
  APPOINTMENT: { label: 'Appointment', color: 'text-[#60A5FA] border-[#3478F6]/35 bg-[#3478F6]/10', icon: CalendarClock },
  REMINDER_ALERT: { label: 'Reminder Alert', color: 'text-[#00D4FF] border-[#00D4FF]/35 bg-[#00D4FF]/10', icon: Bell },
  WEEKLY_REPORT: { label: 'Weekly Report', color: 'text-[#00D4FF] border-[#00D4FF]/35 bg-[#00D4FF]/10', icon: BarChart3 },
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
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Health Timeline</h2>
        <p className="text-sm text-[#94A3B8]">
          Chronological activity feed of capsules, symptoms, appointments, alerts, and reports.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search timeline events..."
            className="w-full rounded-xl border border-slate-800 bg-[#101827] py-2 pl-9 pr-3 text-sm text-[#F8FAFC] focus:border-[#00D4FF]/50 focus:outline-none"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by event category"
          className="rounded-xl border border-slate-800 bg-[#101827] px-3 py-2 text-sm text-[#F8FAFC]"
        >
          <option value="ALL">All Categories</option>
          {Object.entries(TYPE_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
      </div>

      <div className="relative space-y-4 pl-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-slate-800">
        {filtered.map((ev) => {
          const meta = TYPE_META[ev.type] || TYPE_META.REMINDER_ALERT;
          const Icon = meta.icon;
          return (
            <button
              key={ev.id}
              type="button"
              onClick={() => setSelected(ev)}
              className="relative w-full text-left med-card rounded-2xl p-4 hover:border-[#00D4FF]/35 transition-colors"
            >
              <span
                className={`absolute -left-6 top-5 flex h-5 w-5 items-center justify-center rounded-full border ${meta.color}`}
              >
                <Icon className="h-3 w-3" />
              </span>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-[#F8FAFC]">
                  {ev.title}
                </span>
                <span className="font-mono text-xs text-[#94A3B8]">
                  {formatInTimezone(ev.timestamp)}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">{ev.description}</p>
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
          <div className="space-y-3 text-sm text-[#94A3B8]">
            <p>{selected.description}</p>
            <div className="rounded-xl border border-slate-800 bg-[#0B1220] p-3 text-xs font-mono">
              Event Type: {selected.type}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
