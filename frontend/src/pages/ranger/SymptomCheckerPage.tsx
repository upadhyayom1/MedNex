import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertOctagon, HeartPulse, ShieldAlert } from 'lucide-react';
import { COMMON_SYMPTOMS, MEDICAL_DISCLAIMER } from '@/constants';
import { useAppData } from '@/context/AppDataContext';
import { SymptomRecord } from '@/types';
import { StatusBadge, urgencyBadgeProps } from '@/components/common/StatusBadge';
import { formatInTimezone } from '@/utils/date';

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
  const { symptoms, logAndAssessSymptom } = useAppData();
  const [latestResult, setLatestResult] = useState<SymptomRecord | null>(
    symptoms[0] || null
  );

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
      startDate: new Date().toISOString().slice(0, 10),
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
    });
    setLatestResult(record);
    reset({
      category: 'General',
      severity: 4,
      startDate: new Date().toISOString().slice(0, 10),
      duration: '1 day',
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-4 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 shrink-0 text-[#FBBF24] mt-0.5" />
        <p className="text-xs text-[#FDE68A] leading-relaxed">{MEDICAL_DISCLAIMER}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Input Section */}
        <section className="med-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
              Record & Assess Symptom
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Select a common symptom or enter details below for advisory triage guidance.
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
                className="rounded-lg border border-slate-700 bg-[#0B1220] px-2.5 py-1 text-xs text-[#94A3B8] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
              >
                {item.name}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8]">Symptom Name</label>
                <input
                  type="text"
                  placeholder="e.g. Fatigue"
                  {...register('name')}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
                />
                {errors.name && (
                  <p className="mt-1 text-xs text-[#F87171]">{errors.name.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8]">Category</label>
                <select
                  {...register('category')}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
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
                <label className="font-medium text-[#94A3B8]">Severity (1–10)</label>
                <span className="font-mono font-bold text-[#00D4FF]">{severityVal} / 10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                {...register('severity')}
                className="mt-2 w-full accent-[#00D4FF]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8]">Start Date</label>
                <input
                  type="date"
                  {...register('startDate')}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8]">Duration</label>
                <input
                  type="text"
                  placeholder="e.g. 4 hours, 2 days"
                  {...register('duration')}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#94A3B8]">Temp (Optional)</label>
                <input
                  type="text"
                  placeholder="98.6°F"
                  {...register('temperature')}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#94A3B8]">Heart Rate</label>
                <input
                  type="text"
                  placeholder="72 bpm"
                  {...register('heartRate')}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#94A3B8]">Blood Pressure</label>
                <input
                  type="text"
                  placeholder="120/80"
                  {...register('bloodPressure')}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Additional Notes</label>
              <textarea
                rows={2}
                placeholder="Context, triggers, or timing..."
                {...register('notes')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] py-2.5 text-sm font-semibold text-[#080D18] hover:opacity-95"
            >
              {isSubmitting ? 'Analyzing...' : 'Log & Run Advisory Assessment'}
            </button>
          </form>
        </section>

        {/* Assessment Results */}
        <section className="med-card-accent rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
                Assessment Results
              </h2>
              <p className="text-xs text-[#94A3B8]">Self-reported symptom guidance</p>
            </div>
            {latestResult?.assessment && (
              <StatusBadge {...urgencyBadgeProps(latestResult.assessment.urgency)} />
            )}
          </div>

          {latestResult?.assessment ? (
            <div className="space-y-4">
              {latestResult.assessment.redFlagWarnings.length > 0 && (
                <div className="rounded-xl border border-[#EF4444] bg-[#EF4444]/15 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#FCA5A5]">
                    <AlertOctagon className="h-5 w-5" />
                    <span>RED-FLAG EMERGENCY WARNING</span>
                  </div>
                  <ul className="list-disc pl-5 text-xs text-[#FECACA] space-y-1">
                    {latestResult.assessment.redFlagWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4 text-xs space-y-1">
                <p className="font-semibold text-[#F8FAFC]">
                  {latestResult.name} ({latestResult.category}) — Severity {latestResult.severity}/10
                </p>
                <p className="text-[#94A3B8]">
                  Assessed {formatInTimezone(latestResult.assessment.assessedAt)} • Professional care
                  recommended:{' '}
                  <span className="text-[#F8FAFC] font-semibold">
                    {latestResult.assessment.professionalCareRecommended ? 'Yes' : 'Optional / Monitor'}
                  </span>
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Possible Explanations (Not a Diagnosis)
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-[#F8FAFC]">
                  {latestResult.assessment.possibleExplanations.map((ex) => (
                    <li key={ex} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#00D4FF] shrink-0" />
                      <span>{ex}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Recommended Next Steps
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-[#F8FAFC]">
                  {latestResult.assessment.recommendedNextSteps.map((st) => (
                    <li key={st} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#22C55E] shrink-0" />
                      <span>{st}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-[#94A3B8]">
              Log a symptom to view advisory triage guidance.
            </div>
          )}
        </section>
      </div>

      {/* Symptom History */}
      <section className="med-card rounded-2xl p-5">
        <h3 className="font-display text-base font-semibold text-[#F8FAFC] mb-3">
          Symptom History & Previous Assessments
        </h3>
        <div className="space-y-2.5">
          {symptoms.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setLatestResult(s)}
              className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0B1220]/70 p-3.5 hover:border-[#00D4FF]/40"
            >
              <div className="flex items-center gap-3">
                <HeartPulse className="h-4 w-4 text-[#F59E0B] shrink-0" />
                <div>
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    {s.name} <span className="text-xs text-[#94A3B8]">({s.category})</span>
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Duration: {s.duration} • Logged {formatInTimezone(s.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-[#FBBF24]">{s.severity}/10</span>
                {s.assessment && <StatusBadge {...urgencyBadgeProps(s.assessment.urgency)} />}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
