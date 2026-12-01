import { toast } from 'sonner';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertOctagon, HeartPulse, ShieldAlert } from 'lucide-react';
import { COMMON_SYMPTOMS, MEDICAL_DISCLAIMER } from '@/constants';
import { useAppData } from '@/context/AppDataContext';
import { SymptomRecord } from '@/types';
import { StatusBadge, urgencyBadgeProps } from '@/components/common/StatusBadge';
import { formatInTimezone, localDateInput } from '@/utils/date';
import { useAuth } from '@/context/AuthContext';

const symptomSchema = z.object({
  name: z.string().min(2, 'Symptom name is required'),
  category: z.string().min(1, 'Category is required'),
  severity: z.coerce.number().min(1).max(10),
  startDate: z.string().min(1, 'Start date is required'),
  duration: z.string().min(1, 'Duration is required'),
  notes: z.string().optional(),
  temperature: z.string().optional(),
  heartRate: z.string().optional(),
  bloodPressure: z.string().optional(),
});

type SymptomForm = z.infer<typeof symptomSchema>;

export const SymptomCheckerPage: React.FC = () => {
  const { user } = useAuth();
  const { symptoms, logAndAssessSymptom } = useAppData();
  const [selectedResult, setLatestResult] = useState<SymptomRecord | null>(null);
  const latestResult = selectedResult ?? symptoms[0] ?? null;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SymptomForm>({
    resolver: zodResolver(symptomSchema),
    defaultValues: {
      category: 'General',
      severity: 4,
      startDate: localDateInput(new Date(), user?.timezone),
      duration: '1 day',
    },
  });

  const severityVal = watch('severity');

  const onSubmit = async (values: SymptomForm) => {
    const record = await logAndAssessSymptom({
      name: values.name,
      category: values.category,
      severity: values.severity,
      startDate: values.startDate,
      duration: values.duration,
      notes: values.notes,
      measurements: {
        temperature: values.temperature || undefined,
        heartRate: values.heartRate || undefined,
        bloodPressure: values.bloodPressure || undefined,
      },
    }).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Unable to save the symptom');
      return null;
    });
    if (!record) return;
    setLatestResult(record);
    reset({
      category: 'General',
      severity: 4,
      startDate: localDateInput(new Date(), user?.timezone),
      duration: '1 day',
    });
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E8E8] pb-5">
        <span className="editorial-kicker">Informational Symptom Triage</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
          Guided Symptom Checker
        </h2>
        <p className="mt-1 text-sm text-[#666666]">
          Log how you feel and review non-diagnostic guidance, red-flag checks, and next-step options.
        </p>
      </div>

      <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 shrink-0 text-[#B45309] mt-0.5" />
        <p className="text-xs text-[#6B450B] leading-relaxed">{MEDICAL_DISCLAIMER}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Input Form */}
        <section className="med-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
              Record a Symptom
            </h3>
            <p className="text-xs text-[#666666]">
              Choose a common topic or enter your own description below.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {COMMON_SYMPTOMS.map((item) => (
              <button
                key={item.name}
                type="button"
                onClick={() => {
                  setValue('name', item.name);
                  setValue('category', item.category);
                }}
                className="rounded-full border border-[#E5E8E8] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#666666] hover:border-[#07858A] hover:text-[#07858A]"
              >
                {item.name}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#171717]">Symptom Name</label>
                <input
                  type="text"
                  placeholder="e.g. Fatigue"
                  {...register('name')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
                {errors.name && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{errors.name.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171717]">Category</label>
                <select
                  {...register('category')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                >
                  <option value="General">General</option>
                  <option value="Neurological">Neurological</option>
                  <option value="Respiratory">Respiratory</option>
                  <option value="Cardiovascular">Cardiovascular</option>
                  <option value="Digestive">Digestive</option>
                  <option value="Musculoskeletal">Musculoskeletal</option>
                  <option value="Sleep">Sleep</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label className="font-semibold text-[#171717]">Severity (1–10)</label>
                <span className="font-bold text-[#07858A]">{severityVal} / 10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                {...register('severity')}
                className="mt-2 w-full accent-[#07858A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#171717]">Start Date</label>
                <input
                  type="date"
                  {...register('startDate')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171717]">Duration</label>
                <input
                  type="text"
                  placeholder="e.g. 4 hours, 2 days"
                  {...register('duration')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#666666]">Temp (Optional)</label>
                <input
                  type="text"
                  placeholder="37.2 °C"
                  {...register('temperature')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#171717]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#666666]">Heart Rate</label>
                <input
                  type="text"
                  placeholder="72 bpm"
                  {...register('heartRate')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#171717]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#666666]">Blood Pressure</label>
                <input
                  type="text"
                  placeholder="120/80"
                  {...register('bloodPressure')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#171717]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717]">Additional Notes</label>
              <textarea
                rows={2}
                placeholder="Context, triggers, or timing..."
                {...register('notes')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-full bg-[#07858A] py-2.5 text-sm font-semibold text-white hover:bg-[#05696D]"
            >
              {isSubmitting ? 'Reviewing...' : 'Log & Review Guidance'}
            </button>
          </form>
        </section>

        {/* Assessment Results */}
        <section className="med-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E8E8] pb-3">
            <div>
              <span className="editorial-kicker">Advisory Summary</span>
              <h3 className="mt-0.5 font-serif-editorial text-xl font-semibold text-[#171717]">
                Assessment Results
              </h3>
            </div>
            {latestResult?.assessment && (
              <StatusBadge {...urgencyBadgeProps(latestResult.assessment.urgency)} />
            )}
          </div>

          {latestResult?.assessment ? (
            <div className="space-y-4">
              {latestResult.assessment.redFlagWarnings.length > 0 && (
                <div className="rounded-xl border border-[#B91C1C] bg-[#FEF2F2] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#B91C1C]">
                    <AlertOctagon className="h-5 w-5" />
                    <span>URGENT SAFETY WARNING</span>
                  </div>
                  <ul className="list-disc pl-5 text-xs text-[#7F2323] space-y-1">
                    {latestResult.assessment.redFlagWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-4 text-xs space-y-1">
                <p className="font-semibold text-[#171717] text-sm">
                  {latestResult.name} ({latestResult.category}) — Severity {latestResult.severity}/10
                </p>
                <p className="text-[#666666]">
                  Assessed {formatInTimezone(latestResult.assessment.assessedAt)} • Professional care
                  recommended:{' '}
                  <strong className="text-[#171717]">
                    {latestResult.assessment.professionalCareRecommended ? 'Yes' : 'Monitor / Optional'}
                  </strong>
                </p>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#666666]">
                  Possible Explanations (Not a Diagnosis)
                </h4>
                <ul className="mt-2 space-y-1.5 text-sm text-[#666666]">
                  {latestResult.assessment.possibleExplanations.map((ex) => (
                    <li key={ex} className="flex items-start gap-2">
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#07858A] shrink-0" />
                      <span>{ex}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#666666]">
                  Recommended Next Steps
                </h4>
                <ul className="mt-2 space-y-1.5 text-sm text-[#666666]">
                  {latestResult.assessment.recommendedNextSteps.map((st) => (
                    <li key={st} className="flex items-start gap-2">
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#15803D] shrink-0" />
                      <span>{st}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-[#666666]">
              Log a symptom to view non-diagnostic advisory guidance.
            </div>
          )}
        </section>
      </div>

      {/* Symptom History */}
      <section className="med-card rounded-2xl p-5 sm:p-6">
        <h3 className="font-serif-editorial text-lg font-semibold text-[#171717] mb-3">
          Recorded Symptom History
        </h3>
        <div className="divide-y divide-[#E5E8E8]">
          {symptoms.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setLatestResult(s)}
              className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3.5 hover:bg-[#FFFFFF] px-2 rounded-xl transition-colors"
            >
              <div className="flex items-center gap-3">
                <HeartPulse className="h-4 w-4 text-[#B45309] shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-[#171717]">
                    {s.name} <span className="font-normal text-xs text-[#666666]">({s.category})</span>
                  </p>
                  <p className="text-xs text-[#666666]">
                    Duration: {s.duration} • Logged {formatInTimezone(s.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#B45309]">{s.severity}/10</span>
                {s.assessment && <StatusBadge {...urgencyBadgeProps(s.assessment.urgency)} />}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
