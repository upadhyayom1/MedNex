import React, { useState } from 'react';
import { Lock, Pill, HeartPulse, ShieldCheck } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { AssignedRanger } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';

export const DoctorRangersPage: React.FC = () => {
  const { assignedRangers } = useAppData();
  const [selected, setSelected] = useState<AssignedRanger | null>(assignedRangers[0] || null);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
          Assigned Rangers (CareGrant Scoped)
        </h2>
        <p className="text-sm text-[#94A3B8]">
          You can only inspect clinical sections explicitly authorized by each Ranger.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-3">
          {assignedRangers.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelected(r)}
              className={`w-full text-left med-card rounded-2xl p-4 transition-colors ${
                selected?.id === r.id ? 'border-[#00D4FF]/50' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="font-display text-sm font-semibold text-[#F8FAFC]">{r.fullName}</p>
                <span className="font-mono text-xs text-[#00D4FF]">{r.rangerId}</span>
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Active Scopes: {r.scopes.join(', ')}
              </p>
            </button>
          ))}
        </div>

        {selected && (
          <div className="lg:col-span-2 med-card-accent rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                  {selected.fullName}
                </h3>
                <p className="text-xs font-mono text-[#00D4FF]">{selected.rangerId}</p>
              </div>
              <StatusBadge label="CareGrant Active" variant="success" icon="check" />
            </div>

            {/* Summary */}
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4">
                <p className="text-xs text-[#94A3B8]">Adherence Rate</p>
                <p className="mt-1 font-display text-2xl font-bold text-[#4ADE80]">
                  {selected.adherenceRate ?? '—'}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4">
                <p className="text-xs text-[#94A3B8]">Wellness Score</p>
                <p className="mt-1 font-display text-2xl font-bold text-[#00D4FF]">
                  {selected.wellnessScore ?? '—'} / 100
                </p>
              </div>
            </div>

            {/* Shared Medications */}
            <div className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                <Pill className="h-3.5 w-3.5 text-[#00D4FF]" /> Shared Power Capsules
              </h4>
              {selected.scopes.includes('MEDICATIONS') && selected.sharedCapsules ? (
                <div className="space-y-2">
                  {selected.sharedCapsules.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-slate-800 bg-[#0B1220]/70 px-3.5 py-2.5 text-xs flex justify-between"
                    >
                      <span className="font-medium text-[#F8FAFC]">
                        {c.name} ({c.strength})
                      </span>
                      <span className="text-[#94A3B8]">{c.adherenceRate}% adherence</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B1220]/40 p-3 text-xs text-[#64748B]">
                  <Lock className="h-3.5 w-3.5" /> MEDICATIONS scope not granted by Ranger.
                </div>
              )}
            </div>

            {/* Shared Symptoms */}
            <div className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                <HeartPulse className="h-3.5 w-3.5 text-[#F59E0B]" /> Shared Symptoms
              </h4>
              {selected.scopes.includes('SYMPTOMS') && selected.recentSymptoms ? (
                <div className="space-y-2">
                  {selected.recentSymptoms.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-800 bg-[#0B1220]/70 px-3.5 py-2.5 text-xs flex justify-between"
                    >
                      <span className="font-medium text-[#F8FAFC]">{s.name}</span>
                      <span className="font-mono text-[#FBBF24]">Severity {s.severity}/10</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B1220]/40 p-3 text-xs text-[#64748B]">
                  <Lock className="h-3.5 w-3.5" /> SYMPTOMS scope not granted by Ranger.
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#22C55E]" />
              <span>All CareGrant reads are audited in compliance with Ranger Med-Core privacy policy.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
