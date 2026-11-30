import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bot, Pause, Pill, Play } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { StatusBadge, doseStatusBadgeProps } from '@/components/common/StatusBadge';
import { formatInTimezone } from '@/utils/date';

export const CapsuleDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { capsules, doses, updateCapsuleStatus } = useAppData();

  const capsule = capsules.find((c) => c.id === id);
  if (!capsule) {
    return (
      <div className="med-card rounded-2xl p-8 text-center">
        <p className="text-sm text-[#94A3B8]">Power Capsule not found.</p>
        <Link to="/capsules" className="mt-3 inline-block text-xs text-[#00D4FF] hover:underline">
          ← Back to Power Capsules
        </Link>
      </div>
    );
  }

  const capsuleDoses = doses.filter((d) => d.capsuleId === capsule.id);

  return (
    <div className="space-y-6">
      <Link
        to="/capsules"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#00D4FF]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Power Capsules
      </Link>

      <div className="med-card-accent rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#00D4FF]/15 border border-[#00D4FF]/35 text-[#00D4FF]">
              <Pill className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">{capsule.name}</h2>
                <StatusBadge
                  label={capsule.status}
                  variant={capsule.status === 'ACTIVE' ? 'success' : 'warning'}
                />
              </div>
              <p className="text-sm text-[#94A3B8]">
                {capsule.strength} • {capsule.dosageQuantity} {capsule.unit} ({capsule.route})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {capsule.status === 'ACTIVE' ? (
              <button
                type="button"
                onClick={() => updateCapsuleStatus(capsule.id, 'pause')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-2 text-xs font-semibold text-[#FBBF24]"
              >
                <Pause className="h-3.5 w-3.5" /> Pause Capsule
              </button>
            ) : (
              <button
                type="button"
                onClick={() => updateCapsuleStatus(capsule.id, 'resume')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 px-4 py-2 text-xs font-semibold text-[#4ADE80]"
              >
                <Play className="h-3.5 w-3.5" /> Resume Capsule
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4">
            <p className="text-[#64748B]">Schedule & Timezone</p>
            <p className="mt-1 font-medium text-[#F8FAFC]">
              {capsule.frequency.replace('_', ' ')} at {capsule.doseTimes.join(', ')}
            </p>
            <p className="mt-0.5 text-[#94A3B8]">{capsule.timezone}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4">
            <p className="text-[#64748B]">Adherence Rate</p>
            <p className="mt-1 font-display text-xl font-bold text-[#00D4FF]">
              {capsule.adherenceRate}%
            </p>
            <p className="mt-0.5 text-[#94A3B8]">
              Prescribed by {capsule.prescribingDoctor || 'Self-managed'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4">
            <p className="text-[#64748B]">Instructions</p>
            <p className="mt-1 text-[#F8FAFC]">
              {capsule.instructions || 'Follow standard regimen guidance.'}
            </p>
          </div>
        </div>
      </div>

      {/* AI Explanation */}
      <div className="med-card rounded-2xl p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
          <Bot className="h-4 w-4 text-[#00D4FF]" />
          <span>AI-Generated Capsule Explanation</span>
        </div>
        <p className="mt-2 text-sm text-[#94A3B8]">
          {capsule.aiExplanation || 'No explanation available yet.'}
        </p>
        <p className="mt-2 text-[11px] text-[#64748B]">
          Informational summary only. Never alter dosage without consulting your clinician.
        </p>
      </div>

      {/* Dose History */}
      <div className="med-card rounded-2xl p-5">
        <h3 className="font-display text-base font-semibold text-[#F8FAFC] mb-3">
          Recent Dose History
        </h3>
        <div className="space-y-2.5">
          {capsuleDoses.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">No dose occurrences recorded yet.</p>
          ) : (
            capsuleDoses.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B1220]/70 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-medium text-[#F8FAFC]">
                    Scheduled: {formatInTimezone(d.scheduledAt)}
                  </p>
                  {d.takenAt && (
                    <p className="text-[#94A3B8]">Taken: {formatInTimezone(d.takenAt)}</p>
                  )}
                </div>
                <StatusBadge {...doseStatusBadgeProps(d.status)} />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
