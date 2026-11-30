import React, { useMemo, useState } from 'react';
import { Check, Clock, RotateCcw, SkipForward } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { DoseStatus } from '@/types';
import { doseStatusBadgeProps, StatusBadge } from '@/components/common/StatusBadge';
import { formatInTimezone, formatTimeOnly } from '@/utils/date';

type FilterTab = 'ALL' | 'UPCOMING' | 'OVERDUE' | 'TAKEN' | 'MISSED';

export const DoseTrackerPage: React.FC = () => {
  const { doses, updateDoseStatus } = useAppData();
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'weekly'>('timeline');

  const filtered = useMemo(() => {
    if (filter === 'ALL') return doses;
    return doses.filter((d) => d.status === filter);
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

  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <span className="editorial-kicker">Daily Adherence Log</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
            Dose Tracker
          </h2>
          <p className="mt-1 text-sm text-[#415953]">
            Mark doses taken, record deliberate skips, snooze reminders, or correct past entries.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#E5E0D5] bg-white p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
              viewMode === 'timeline' ? 'bg-[#0E7C7B] text-white' : 'text-[#415953]'
            }`}
          >
            Daily Schedule
          </button>
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
              viewMode === 'weekly' ? 'bg-[#0E7C7B] text-white' : 'text-[#415953]'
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
                ? 'border-[#0E7C7B] bg-[#E8F3F2] text-[#0E7C7B]'
                : 'border-[#E5E0D5] bg-white text-[#415953] hover:text-[#16302B]'
            }`}
          >
            {tab.charAt(0) + tab.slice(1).toLowerCase()} ({counts[tab]})
          </button>
        ))}
      </div>

      {viewMode === 'weekly' ? (
        <div className="med-card rounded-2xl p-5">
          <h3 className="font-serif-editorial text-lg font-semibold text-[#16302B] mb-4">
            Weekly Completion Summary
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
            {weekDays.map((day, idx) => (
              <div
                key={day}
                className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] p-3 text-center"
              >
                <p className="text-xs font-semibold text-[#415953]">{day}</p>
                <p className="mt-2 font-serif-editorial text-xl font-semibold text-[#16302B]">
                  {idx === 2 || idx === 4 ? '3/4' : '4/4'}
                </p>
                <span
                  className={`mt-1 inline-block text-[11px] font-semibold ${
                    idx === 2 || idx === 4 ? 'text-[#9A6314]' : 'text-[#1F6E4A]'
                  }`}
                >
                  {idx === 2 || idx === 4 ? '1 Missed' : '100%'}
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
                    <span className="font-serif-editorial text-lg font-semibold text-[#16302B]">
                      {dose.capsuleName}
                    </span>
                    <span className="text-xs text-[#6A7F79]">{dose.strength}</span>
                    <StatusBadge {...badge} />
                  </div>
                  <p className="mt-1 text-xs text-[#415953]">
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
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0E7C7B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A6261]"
                      >
                        <Check className="h-3.5 w-3.5" /> Mark Taken
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'skip')}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#415953] hover:text-[#16302B]"
                      >
                        <SkipForward className="h-3.5 w-3.5" /> Skip
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'snooze')}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#B7D9D7] bg-[#E8F3F2] px-3 py-1.5 text-xs font-semibold text-[#0E7C7B]"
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
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD4CE] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-semibold text-[#415953] hover:border-[#0E7C7B] hover:text-[#16302B]"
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
            <h3 className="font-serif-editorial text-lg font-semibold text-[#16302B]">
              14-Day Adherence Pattern
            </h3>
            <p className="text-xs text-[#415953]">Daily completion rate across recent days</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#415953]">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#1F6E4A]" /> 100%
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#9A6314]" /> Partial
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#B33A3A]" /> Missed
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
                  ? 'bg-[#E9F5EE] border-[#BEE3CC] text-[#1F6E4A]'
                  : pct >= 75
                  ? 'bg-[#FDF4E3] border-[#F0D6A3] text-[#9A6314]'
                  : 'bg-[#FCECEC] border-[#F2BEBE] text-[#B33A3A]'
              }`}
            >
              {pct}%
            </div>
          ))}
        </div>
      </section>

      {/* Capsule History Table */}
      <section className="med-card rounded-2xl p-5">
        <h3 className="font-serif-editorial text-lg font-semibold text-[#16302B] mb-4">
          Dose Occurrence History
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E0D5] text-[#6A7F79] uppercase tracking-wider">
              <tr>
                <th className="pb-3 pr-4">Power Capsule</th>
                <th className="pb-3 pr-4">Scheduled Time</th>
                <th className="pb-3 pr-4">Actual Taken Time</th>
                <th className="pb-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E0D5]">
              {doses.map((d) => (
                <tr key={d.id} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 pr-4 font-semibold text-[#16302B]">
                    {d.capsuleName} <span className="font-normal text-[#6A7F79]">({d.strength})</span>
                  </td>
                  <td className="py-3 pr-4 text-[#415953]">{formatInTimezone(d.scheduledAt)}</td>
                  <td className="py-3 pr-4 text-[#415953]">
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
