import React, { useMemo, useState } from 'react';
import { Check, Clock, RotateCcw, SkipForward } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { DoseStatus } from '@/types';
import { doseStatusBadgeProps, StatusBadge } from '@/components/common/StatusBadge';
import { formatInTimezone, formatTimeOnly } from '@/utils/date';
import { addDays, startOfWeek, isSameDay, format } from 'date-fns';

type FilterTab = 'ALL' | 'UPCOMING' | 'OVERDUE' | 'TAKEN' | 'MISSED';

export const DoseTrackerPage: React.FC = () => {
  const { doses, updateDoseStatus } = useAppData();
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'weekly'>('timeline');

  const filtered = useMemo(() => {
    if (filter === 'ALL') return doses;
    return doses.filter((d) => d.status === filter || (filter === 'UPCOMING' && d.status === 'SNOOZED'));
  }, [doses, filter]);

  const counts = useMemo(
    () => ({
      ALL: doses.length,
      UPCOMING: doses.filter((d) => d.status === 'UPCOMING' || d.status === 'SNOOZED').length,
      OVERDUE: doses.filter((d) => d.status === 'OVERDUE').length,
      TAKEN: doses.filter((d) => d.status === 'TAKEN').length,
      MISSED: doses.filter((d) => d.status === 'MISSED').length,
    }),
    [doses]
  );

  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, offset) => {
    const day = addDays(weekStart, offset);
    const items = doses.filter((dose) => isSameDay(day, new Date(dose.scheduledAt)));
    return {
      label: format(day, 'EEE'),
      total: items.length,
      taken: items.filter((dose) => dose.status === 'TAKEN').length,
      missed: items.filter((dose) => dose.status === 'MISSED').length,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E8E8] pb-5">
        <div>
          <span className="editorial-kicker">Daily Adherence Log</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            Dose Tracker
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            Mark doses taken, record deliberate skips, snooze reminders, or correct past entries.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#E5E8E8] bg-white p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
              viewMode === 'timeline' ? 'bg-[#07858A] text-white' : 'text-[#666666]'
            }`}
          >
            Daily Schedule
          </button>
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
              viewMode === 'weekly' ? 'bg-[#07858A] text-white' : 'text-[#666666]'
            }`}
          >
            Weekly Grid
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'UPCOMING', 'OVERDUE', 'TAKEN', 'MISSED'] as FilterTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab
                ? 'border-[#07858A] bg-[#E4F1F3] text-[#07858A]'
                : 'border-[#E5E8E8] bg-white text-[#666666] hover:text-[#171717]'
            }`}
          >
            {tab.charAt(0) + tab.slice(1).toLowerCase()} ({counts[tab]})
          </button>
        ))}
      </div>

      {viewMode === 'weekly' ? (
        <div className="med-card rounded-2xl p-5">
          <h3 className="font-serif-editorial text-lg font-semibold text-[#171717] mb-4">
            Weekly Completion Summary
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
            {weekDays.map((day) => (
              <div
                key={day.label}
                className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-3 text-center"
              >
                <p className="text-xs font-semibold text-[#666666]">{day.label}</p>
                <p className="mt-2 font-serif-editorial text-xl font-semibold text-[#171717]">
                  {day.taken}/{day.total}
                </p>
                <span
                  className={`mt-1 inline-block text-[11px] font-semibold ${
                    day.missed ? 'text-[#B45309]' : 'text-[#15803D]'
                  }`}
                >
                  {day.missed ? `${day.missed} missed` : day.total ? `${Math.round(day.taken / day.total * 100)}%` : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((dose) => {
            const badge = doseStatusBadgeProps(dose.status);
            const canAct =
              dose.status === 'UPCOMING' ||
              dose.status === 'OVERDUE' ||
              dose.status === 'SNOOZED';
            return (
              <div
                key={dose.id}
                className="med-card rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-serif-editorial text-lg font-semibold text-[#171717]">
                      {dose.capsuleName}
                    </span>
                    <span className="text-xs text-[#666666]">{dose.strength}</span>
                    <StatusBadge {...badge} />
                  </div>
                  <p className="mt-1 text-xs text-[#666666]">
                    {dose.dosage} • Scheduled {formatInTimezone(dose.scheduledAt)}
                    {dose.takenAt ? ` • Actual ${formatTimeOnly(dose.takenAt)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canAct ? (
                    <>
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'take')}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#07858A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
                      >
                        <Check className="h-3.5 w-3.5" /> Mark Taken
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'skip')}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#666666] hover:text-[#171717]"
                      >
                        <SkipForward className="h-3.5 w-3.5" /> Skip
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'snooze')}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#B6DCE0] bg-[#E4F1F3] px-3 py-1.5 text-xs font-semibold text-[#07858A]"
                      >
                        <Clock className="h-3.5 w-3.5" /> Snooze 15m
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        updateDoseStatus(
                          dose.id,
                          'correct',
                          (dose.status === 'TAKEN' ? 'UPCOMING' : 'TAKEN') as DoseStatus
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#666666] hover:border-[#07858A] hover:text-[#171717]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {dose.status === 'TAKEN' ? 'Undo to Upcoming' : 'Correct to Taken'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 14-Day Dose Adherence Heatmap */}
      <section className="med-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-serif-editorial text-lg font-semibold text-[#171717]">
              14-Day Adherence Pattern
            </h3>
            <p className="text-xs text-[#666666]">Daily completion rate across recent days</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#666666]">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#15803D]" /> 100%
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#B45309]" /> Partial
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#B91C1C]" /> Missed
            </span>
          </div>
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
          {[100, 100, 75, 100, 100, 100, 50, 100, 100, 75, 100, 100, 75, 100].map((pct, i) => (
            <div
              key={i}
              title={`Day -${14 - i}: ${pct}%`}
              className={`h-9 rounded-lg border flex items-center justify-center text-[11px] font-semibold ${
                pct === 100
                  ? 'bg-[#ECFDF5] border-[#BBF7D0] text-[#15803D]'
                  : pct >= 75
                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              }`}
            >
              {pct}%
            </div>
          ))}
        </div>
      </section>

      {/* Capsule History Table */}
      <section className="med-card rounded-2xl p-5">
        <h3 className="font-serif-editorial text-lg font-semibold text-[#171717] mb-4">
          Dose Occurrence History
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E8E8] text-[#666666] uppercase tracking-wider">
              <tr>
                <th className="pb-3 pr-4">Power Capsule</th>
                <th className="pb-3 pr-4">Scheduled Time</th>
                <th className="pb-3 pr-4">Actual Taken Time</th>
                <th className="pb-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E8E8]">
              {doses.map((d) => (
                <tr key={d.id} className="hover:bg-[#FFFFFF]">
                  <td className="py-3 pr-4 font-semibold text-[#171717]">
                    {d.capsuleName} <span className="font-normal text-[#666666]">({d.strength})</span>
                  </td>
                  <td className="py-3 pr-4 text-[#666666]">{formatInTimezone(d.scheduledAt)}</td>
                  <td className="py-3 pr-4 text-[#666666]">
                    {d.takenAt ? formatInTimezone(d.takenAt) : '—'}
                  </td>
                  <td className="py-3">
                    <StatusBadge {...doseStatusBadgeProps(d.status)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
