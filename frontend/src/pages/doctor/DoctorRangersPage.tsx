import React, { useState } from 'react';
import { HeartPulse, Lock, Pill, ShieldCheck } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { StatusBadge } from '@/components/common/StatusBadge';

export const DoctorRangersPage: React.FC = () => {
  const { assignedRangers } = useAppData();
  const [selectedId, setSelectedId] = useState<string>();
  const selected = assignedRangers.find((ranger) => ranger.id === selectedId) ?? assignedRangers[0];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E8E8] pb-5">
        <span className="editorial-kicker">Care-Grant Scoped Access</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
          Shared Ranger Workspace
        </h2>
        <p className="mt-1 text-sm text-[#666666]">
          Only sections actively authorized by each Ranger’s Care Grant are displayed here.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="space-y-3">
          {assignedRangers.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`w-full text-left med-card rounded-2xl p-4 transition-colors ${
                selected?.id === r.id ? 'border-[#07858A] bg-[#E4F1F3]/40' : 'hover:border-[#07858A]/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="font-serif-editorial text-base font-semibold text-[#171717]">
                  {r.fullName}
                </p>
                <span className="text-xs font-semibold text-[#07858A]">{r.rangerId}</span>
              </div>
              <p className="mt-1 text-xs text-[#666666]">Scopes: {r.scopes.join(', ')}</p>
            </button>
          ))}
        </div>

        {selected && (
          <div className="lg:col-span-2 med-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E8E8] pb-4">
              <div>
                <h3 className="font-serif-editorial text-2xl font-semibold text-[#171717]">
                  {selected.fullName}
                </h3>
                <p className="text-xs font-semibold text-[#07858A]">{selected.rangerId}</p>
              </div>
              <StatusBadge label="Care Grant Active" variant="success" icon="check" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-4">
                <p className="text-xs font-semibold text-[#666666]">Adherence Rate</p>
                <p className="mt-1 font-serif-editorial text-2xl font-semibold text-[#15803D]">
                  {selected.adherenceRate ?? '—'}%
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-4">
                <p className="text-xs font-semibold text-[#666666]">Wellness Score</p>
                <p className="mt-1 font-serif-editorial text-2xl font-semibold text-[#07858A]">
                  {selected.wellnessScore ?? '—'} / 100
                </p>
              </div>
            </div>

            {/* Shared Medications */}
            <div className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#666666]">
                <Pill className="h-3.5 w-3.5 text-[#07858A]" /> Shared Power Capsules
              </h4>
              {selected.scopes.includes('MEDICATIONS') && selected.sharedCapsules ? (
                <div className="space-y-2">
                  {selected.sharedCapsules.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] px-4 py-2.5 text-xs flex justify-between"
                    >
                      <span className="font-semibold text-[#171717]">
                        {c.name} ({c.strength})
                      </span>
                      <span className="text-[#666666]">{c.strength}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-[#E5E8E8] bg-[#F7F9F9] p-3 text-xs text-[#666666]">
                  <Lock className="h-3.5 w-3.5" /> MEDICATIONS scope has not been granted by this Ranger.
                </div>
              )}
            </div>

            {/* Shared Symptoms */}
            <div className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#666666]">
                <HeartPulse className="h-3.5 w-3.5 text-[#B45309]" /> Shared Symptoms
              </h4>
              {selected.scopes.includes('SYMPTOMS') && selected.recentSymptoms ? (
                <div className="space-y-2">
                  {selected.recentSymptoms.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] px-4 py-2.5 text-xs flex justify-between"
                    >
                      <span className="font-semibold text-[#171717]">{s.name}</span>
                      <span className="font-semibold text-[#B45309]">Severity {s.severity}/10</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-[#E5E8E8] bg-[#F7F9F9] p-3 text-xs text-[#666666]">
                  <Lock className="h-3.5 w-3.5" /> SYMPTOMS scope has not been granted by this Ranger.
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#666666] pt-2 border-t border-[#E5E8E8]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" />
              <span>All shared record views are recorded in audit logs to protect member privacy.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
