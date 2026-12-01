import React, { useState } from 'react';
import { Activity, HeartPulse, Leaf, Moon, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { MorningWellnessIllustration } from '@/components/common/EditorialIllustrations';

type TopicKey = 'sleep' | 'recovery' | 'activity' | 'stress' | 'adherence';

const TOPICS: Record<
  TopicKey,
  {
    kicker: string;
    title: string;
    metric: string;
    summary: string;
    tip: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  recovery: {
    kicker: 'Recovery & Rest',
    title: 'Steady physical recovery',
    metric: '82% readiness',
    summary: 'Consistent evening rest and hydration are supporting steady recovery across the week.',
    tip: 'Keep your evening wind-down routine predictable to support overnight restoration.',
    icon: HeartPulse,
  },
  sleep: {
    kicker: 'Sleep Health',
    title: '7h 42m average rest',
    metric: '+18 min vs baseline',
    summary: 'Earlier bedtime windows align well with your late-evening capsule schedule.',
    tip: 'Pair your bedtime capsule with brushing your teeth or reading for 10 minutes.',
    icon: Moon,
  },
  activity: {
    kicker: 'Daily Movement',
    title: 'Consistent moderate activity',
    metric: '74% daily target',
    summary: 'Balanced daytime movement helps keep energy and mood steady without overexertion.',
    tip: 'Short post-meal walks can support digestion and afternoon focus.',
    icon: Activity,
  },
  stress: {
    kicker: 'Stress & Calm',
    title: 'Low autonomic strain',
    metric: '28% load',
    summary: 'Self-reported tension remains mild and manageable across recent check-ins.',
    tip: 'Take five slow breaths before logging evening health check-ins.',
    icon: Sparkles,
  },
  adherence: {
    kicker: 'Medication Routine',
    title: 'Strong capsule consistency',
    metric: '91% on-time',
    summary: 'Morning capsules are rarely missed; evening windows benefit from a 15-minute reminder.',
    tip: 'Review Reminder Preferences in Settings to adjust quiet hours or lead times.',
    icon: Leaf,
  },
};

export const OrbitalBiometricCard: React.FC<{ adherencePct: number | null }> = ({
  adherencePct,
}) => {
  const { isDemoSession } = useAuth();
  const [activeKey, setActiveKey] = useState<TopicKey>('adherence');
  const topic =
    activeKey === 'adherence'
      ? { ...TOPICS.adherence, metric: adherencePct == null ? 'Insufficient data' : `${adherencePct}% today` }
      : TOPICS[activeKey];
  const active = isDemoSession ? topic : {
    ...topic,
    metric: activeKey === 'adherence' ? topic.metric : 'No measurements',
    title: topic.kicker,
    summary: activeKey === 'adherence' ? 'Based on completed and missed doses recorded today.' : 'No measurements are connected for this topic.',
    tip: activeKey === 'adherence' ? topic.tip : '',
  };

  return (
    <section className="med-card rounded-xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E8E8] pb-4">
        <div>
          <span className="editorial-kicker">Health Topics</span>
          <h3 className="mt-1 text-xl font-bold text-[#171717]">
            Your Routine & Wellness Focus
          </h3>
        </div>
        <MorningWellnessIllustration className="w-24 h-20 shrink-0 hidden sm:block" />
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Wellness focus areas">
        {(Object.keys(TOPICS) as TopicKey[]).map((key) => {
          const item = TOPICS[key];
          const Icon = item.icon;
          const isSelected = activeKey === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveKey(key)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'border-[#07858A] bg-[#E4F1F3] text-[#07858A]'
                  : 'border-[#E5E8E8] bg-white text-[#666666] hover:border-[#07858A]/50 hover:text-[#171717]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.kicker}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-[#E5E8E8] bg-[#F7F9F9] p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#07858A]">
            {active.kicker}
          </span>
          <span className="rounded-full bg-[#ECFDF5] border border-[#BBF7D0] px-2.5 py-0.5 text-xs font-semibold text-[#15803D]">
            {active.metric}
          </span>
        </div>
        <h4 className="text-lg font-bold text-[#171717]">{active.title}</h4>
        <p className="text-sm leading-relaxed text-[#666666]">{active.summary}</p>
        <p className="pt-1 text-xs text-[#666666]">
          <strong className="text-[#171717]">Practical tip:</strong> {active.tip}
        </p>
      </div>
    </section>
  );
};
