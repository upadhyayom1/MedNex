import React, { useState } from 'react';
import { Activity, HeartPulse, Leaf, Moon, Sparkles } from 'lucide-react';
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

export const OrbitalBiometricCard: React.FC<{ adherencePct?: number }> = ({
  adherencePct = 91,
}) => {
  const [activeKey, setActiveKey] = useState<TopicKey>('adherence');
  const active =
    activeKey === 'adherence'
      ? { ...TOPICS.adherence, metric: `${adherencePct}% on-time` }
      : TOPICS[activeKey];

  return (
    <section className="med-card rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E0D5] pb-4">
        <div>
          <span className="editorial-kicker">Everyday Health Topics</span>
          <h3 className="mt-1 font-serif-editorial text-xl font-semibold text-[#16302B]">
            Your Routine & Wellness Focus
          </h3>
        </div>
        <MorningWellnessIllustration className="w-24 h-20 shrink-0 hidden sm:block" />
      </div>

      {/* Topic Selector Tabs */}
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
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'border-[#0E7C7B] bg-[#E8F3F2] text-[#0E7C7B]'
                  : 'border-[#E5E0D5] bg-[#FAF9F6] text-[#415953] hover:border-[#0E7C7B]/40 hover:text-[#16302B]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.kicker}</span>
            </button>
          );
        })}
      </div>

      {/* Editorial Spotlight Panel */}
      <div className="rounded-2xl border border-[#E5E0D5] bg-[#FAF9F6] p-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#0E7C7B]">
            {active.kicker}
          </span>
          <span className="rounded-full bg-[#E9F5EE] border border-[#BEE3CC] px-2.5 py-0.5 text-xs font-semibold text-[#1F6E4A]">
            {active.metric}
          </span>
        </div>
        <h4 className="font-serif-editorial text-lg font-semibold text-[#16302B]">
          {active.title}
        </h4>
        <p className="text-sm leading-relaxed text-[#415953]">{active.summary}</p>
        <p className="pt-1 text-xs text-[#6A7F79]">
          <strong className="text-[#16302B]">Practical tip:</strong> {active.tip}
        </p>
      </div>
    </section>
  );
};
