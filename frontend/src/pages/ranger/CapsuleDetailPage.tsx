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
        <p className="text-sm text-[#415953]">Power Capsule not found.</p>
        <Link to="/capsules" className="mt-3 inline-block text-xs font-semibold text-[#0E7C7B] hover:underline">
          ← Back to Power Capsules
        </Link>
      </div>
    );
  }

  const capsuleDoses = doses.filter((d) => d.capsuleId === capsule.id);

  return (
    <div className="space-y-6 max-w-4xl">
      <Link
        to="/capsules"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7C7B] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Medication Directory
      </Link>

      <article className="med-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E0D5] pb-5">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F3F2] border border-[#B7D9D7] text-[#0E7C7B]">
              <Pill className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
                  {capsule.name}
                </h2>
                <StatusBadge
                  label={capsule.status}
                  variant={capsule.status === 'ACTIVE' ? 'success' : 'warning'}
                />
              </div>
              <p className="text-sm text-[#415953]">
                {capsule.strength} • {capsule.dosageQuantity} {capsule.unit} ({capsule.route})
              </p>
            </div>
          </div>

          <div>
            {capsule.status === 'ACTIVE' ? (
              <button
                type="button"
                onClick={() => updateCapsuleStatus(capsule.id, 'pause')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#F0D6A3] bg-[#FDF4E3] px-4 py-2 text-xs font-semibold text-[#9A6314]"
              >
                <Pause className="h-3.5 w-3.5" /> Pause Schedule
              </button>
            ) : (
              <button
                type="button"
                onClick={() => updateCapsuleStatus(capsule.id, 'resume')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#BEE3CC] bg-[#E9F5EE] px-4 py-2 text-xs font-semibold text-[#1F6E4A]"
              >
                <Play className="h-3.5 w-3.5" /> Resume Schedule
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] p-4">
            <p className="font-bold uppercase tracking-wider text-[10px] text-[#6A7F79]">
              Schedule & Timezone
            </p>
            <p className="mt-1.5 font-semibold text-[#16302B]">
              {capsule.frequency.replace('_', ' ')} at {capsule.doseTimes.join(', ')}
            </p>
            <p className="mt-0.5 text-[#415953]">{capsule.timezone}</p>
          </div>
          <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] p-4">
            <p className="font-bold uppercase tracking-wider text-[10px] text-[#6A7F79]">
              Adherence Rate
            </p>
            <p className="mt-1.5 font-serif-editorial text-2xl font-semibold text-[#0E7C7B]">
              {capsule.adherenceRate}%
            </p>
            <p className="mt-0.5 text-[#415953]">
              Prescribed by {capsule.prescribingDoctor || 'Self-managed'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] p-4">
            <p className="font-bold uppercase tracking-wider text-[10px] text-[#6A7F79]">
              Administration Guidance
            </p>
            <p className="mt-1.5 text-[#16302B] leading-relaxed">
              {capsule.instructions || 'Follow standard regimen guidance.'}
            </p>
          </div>
        </div>

        {/* Plain-Language Advisory Guide */}
        <div className="rounded-2xl border border-[#B7D9D7] bg-[#E8F3F2]/60 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#16302B]">
            <Bot className="h-4 w-4 text-[#0E7C7B]" />
            <span>Plain-Language Medication Summary</span>
          </div>
          <p className="text-sm text-[#415953] leading-relaxed">
            {capsule.aiExplanation || 'No plain-language summary available yet.'}
          </p>
          <p className="text-[11px] text-[#6A7F79]">
            Informational overview only. Never alter your dosage or timing without consulting your clinician.
          </p>
        </div>

        {/* Dose History */}
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold text-[#16302B] mb-3">
            Recent Dose Log
          </h3>
          <div className="divide-y divide-[#E5E0D5] rounded-xl border border-[#E5E0D5]">
            {capsuleDoses.length === 0 ? (
              <p className="p-4 text-xs text-[#415953]">No dose occurrences recorded yet.</p>
            ) : (
              capsuleDoses.map((d) => (
                <div key={d.id} className="flex items-center justify-between px-4 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#16302B]">
                      Scheduled: {formatInTimezone(d.scheduledAt)}
                    </p>
                    {d.takenAt && (
                      <p className="text-[#415953]">Taken: {formatInTimezone(d.takenAt)}</p>
                    )}
                  </div>
                  <StatusBadge {...doseStatusBadgeProps(d.status)} />
                </div>
              ))
            )}
          </div>
        </div>
      </article>
    </div>
  );
};
