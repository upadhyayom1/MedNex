import React, { useState } from 'react';
import { HeartPulse, Lock, Pill, ShieldCheck } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { AssignedRanger } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';

export const DoctorRangersPage: React.FC = () => {
  const { assignedRangers } = useAppData();
  const [selected, setSelected] = useState<AssignedRanger | null>(assignedRangers[0] || null);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E0D5] pb-5">
        <span className="editorial-kicker">Care-Grant Scoped Access</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
          Shared Ranger Workspace
        </h2>
        <p className="mt-1 text-sm text-[#415953]">
          Only sections actively authorized by each Ranger’s Care Grant are displayed here.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="space-y-3">
          {assignedRangers.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelected(r)}
              className={`w-full text-left med-card rounded-2xl p-4 transition-colors ${
                selected?.id === r.id ? 'border-[#0E7C7B] bg-[#E8F3F2]/40' : 'hover:border-[#0E7C7B]/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="font-serif-editorial text-base font-semibold text-[#16302B]">
                  {r.fullName}
                </p>
                <span className="text-xs font-semibold text-[#0E7C7B]">{r.rangerId}</span>
              </div>
              <p className="mt-1 text-xs text-[#415953]">Scopes: {r.scopes.join(', ')}</p>
            </button>
          ))}
        </div>

        {selected && (
          <div className="lg:col-span-2 med-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E0D5] pb-4">
              <div>
                <h3 className="font-serif-editorial text-2xl font-semibold text-[#16302B]">
                  {selected.fullName}
                </h3>
                <p className="text-xs font-semibold text-[#0E7C7B]">{selected.rangerId}</p>
              </div>
              <StatusBadge label="Care Grant Active" variant="success" icon="check" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] p-4">
                <p className="text-xs font-semibold text-[#415953]">Adherence Rate</p>
                <p className="mt-1 font-serif-editorial text-2xl font-semibold text-[#1F6E4A]">
                  {selected.adherenceRate ?? '—'}%
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] p-4">
                <p className="text-xs font-semibold text-[#415953]">Wellness Score</p>
                <p className="mt-1 font-serif-editorial text-2xl font-semibold text-[#0E7C7B]">
                  {selected.wellnessScore ?? '—'} / 100
                </p>
              </div>
            </div>

            {/* Shared Medications */}
            <div className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6A7F79]">
                <Pill className="h-3.5 w-3.5 text-[#0E7C7B]" /> Shared Power Capsules
              </h4>
              {selected.scopes.includes('MEDICATIONS') && selected.sharedCapsules ? (
                <div className="space-y-2">
                  {selected.sharedCapsules.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] px-4 py-2.5 text-xs flex justify-between"
                    >
                      <span className="font-semibold text-[#16302B]">
                        {c.name} ({c.strength})
                      </span>
                      <span className="text-[#415953]">{c.adherenceRate}% adherence</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-[#E5E0D5] bg-[#F3F1EC] p-3 text-xs text-[#6A7F79]">
                  <Lock className="h-3.5 w-3.5" /> MEDICATIONS scope has not been granted by this Ranger.
                </div>
              )}
            </div>

            {/* Shared Symptoms */}
            <div className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6A7F79]">
                <HeartPulse className="h-3.5 w-3.5 text-[#9A6314]" /> Shared Symptoms
              </h4>
              {selected.scopes.includes('SYMPTOMS') && selected.recentSymptoms ? (
                <div className="space-y-2">
                  {selected.recentSymptoms.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] px-4 py-2.5 text-xs flex justify-between"
                    >
                      <span className="font-semibold text-[#16302B]">{s.name}</span>
                      <span className="font-semibold text-[#9A6314]">Severity {s.severity}/10</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-[#E5E0D5] bg-[#F3F1EC] p-3 text-xs text-[#6A7F79]">
                  <Lock className="h-3.5 w-3.5" /> SYMPTOMS scope has not been granted by this Ranger.
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#6A7F79] pt-2 border-t border-[#E5E0D5]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#1F6E4A]" />
              <span>All shared record views are recorded in audit logs to protect member privacy.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
