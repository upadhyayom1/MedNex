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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Dose Tracker</h2>
          <p className="text-sm text-[#94A3B8]">
            Record taken, skipped, or snoozed doses and correct past occurrences.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#101827] p-1">
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              viewMode === 'timeline'
                ? 'bg-[#00D4FF]/15 text-[#00D4FF]'
                : 'text-[#94A3B8]'
            }`}
          >
            Daily Timeline
          </button>
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              viewMode === 'weekly'
                ? 'bg-[#00D4FF]/15 text-[#00D4FF]'
                : 'text-[#94A3B8]'
            }`}
          >
            Weekly Overview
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
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab
                ? 'border-[#00D4FF]/40 bg-[#00D4FF]/15 text-[#00D4FF]'
                : 'border-slate-800 bg-[#101827] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {tab} ({counts[tab]})
          </button>
        ))}
      </div>

      {viewMode === 'weekly' ? (
        <div className="med-card rounded-2xl p-5">
          <h3 className="font-display text-base font-semibold text-[#F8FAFC] mb-4">
            Weekly Adherence Grid
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
            {weekDays.map((day, idx) => (
              <div
                key={day}
                className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-3 text-center"
              >
                <p className="text-xs font-semibold text-[#94A3B8]">{day}</p>
                <p className="mt-2 font-display text-lg font-bold text-[#F8FAFC]">
                  {idx === 2 || idx === 4 ? '3/4' : '4/4'}
                </p>
                <span
                  className={`mt-1 inline-block text-[10px] font-medium ${
                    idx === 2 || idx === 4 ? 'text-[#FBBF24]' : 'text-[#4ADE80]'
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
                className="med-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-semibold text-[#F8FAFC]">
                      {dose.capsuleName}
                    </span>
                    <span className="font-mono text-xs text-[#94A3B8]">{dose.strength}</span>
                    <StatusBadge {...badge} />
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">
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
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#22C55E]/20 border border-[#22C55E]/40 px-3 py-1.5 text-xs font-semibold text-[#4ADE80]"
                      >
                        <Check className="h-3.5 w-3.5" /> Mark Taken
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'skip')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                      >
                        <SkipForward className="h-3.5 w-3.5" /> Skip
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'snooze')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-3 py-1.5 text-xs font-medium text-[#00D4FF]"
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
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />{' '}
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
      <section className="med-card rounded-[20px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-semibold text-[#F2F4EF]">14-Day Dose History Heatmap</h3>
            <p className="text-xs text-[#9CA396]">Daily capsule completion intensity</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#9CA396]">
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#A6C965]" /> 100%</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#D4B46A]" /> Partial</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-[#D17B72]" /> Missed</span>
          </div>
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
          {[100, 100, 75, 100, 100, 100, 50, 100, 100, 75, 100, 100, 75, 100].map((pct, i) => (
            <div
              key={i}
              title={`Day -${14 - i}: ${pct}%`}
              className={`h-8 rounded-lg border border-white/[0.06] flex items-center justify-center font-mono text-[10px] font-semibold ${
                pct === 100
                  ? 'bg-[#A6C965]/25 text-[#B9DC78]'
                  : pct >= 75
                  ? 'bg-[#D4B46A]/25 text-[#D4B46A]'
                  : 'bg-[#D17B72]/25 text-[#E59890]'
              }`}
            >
              {pct}%
            </div>
          ))}
        </div>
      </section>

      {/* Capsule History Table */}
      <section className="med-card rounded-2xl p-5">
        <h3 className="font-display text-base font-semibold text-[#F8FAFC] mb-4">
          Capsule Dose History
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-[#94A3B8] uppercase tracking-wider">
              <tr>
                <th className="pb-3 pr-4">Power Capsule</th>
                <th className="pb-3 pr-4">Scheduled Time</th>
                <th className="pb-3 pr-4">Actual Taken Time</th>
                <th className="pb-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {doses.map((d) => (
                <tr key={d.id} className="hover:bg-slate-800/30">
                  <td className="py-3 pr-4 font-medium text-[#F8FAFC]">
                    {d.capsuleName} <span className="text-[#94A3B8]">({d.strength})</span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-[#94A3B8]">
                    {formatInTimezone(d.scheduledAt)}
                  </td>
                  <td className="py-3 pr-4 font-mono text-[#94A3B8]">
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
