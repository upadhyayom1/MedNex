import React from 'react';

interface WellnessGaugeProps {
  score: number;
  status: string;
  components: { label: string; value: number }[];
}

export const WellnessGauge: React.FC<WellnessGaugeProps> = ({ score, status, components }) => {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="med-card-accent rounded-2xl p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F8FAFC]">Wellness Score</h3>
          <p className="text-xs text-[#94A3B8]">Composite Morphin Telemetry</p>
        </div>
        <span className="rounded-full border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-2.5 py-0.5 text-xs font-medium text-[#00D4FF]">
          {status}
        </span>
      </div>

      <div className="my-5 flex items-center justify-center">
        <div className="relative flex h-36 w-36 items-center justify-center">
          <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140" aria-label={`Wellness score ${clamped} out of 100`}>
            <circle
              cx="70"
              cy="70"
              r={radius}
              stroke="rgba(148, 163, 184, 0.14)"
              strokeWidth="10"
              fill="none"
            />
            <circle
              cx="70"
              cy="70"
              r={radius}
              stroke="url(#wellnessGrad)"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
            <defs>
              <linearGradient id="wellnessGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00D4FF" />
                <stop offset="100%" stopColor="#22C55E" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute flex flex-col items-center">
            <span className="font-display text-3xl font-bold text-[#F8FAFC] tabular-nums">
              {clamped}
            </span>
            <span className="text-[11px] uppercase tracking-wider text-[#94A3B8]">/ 100</span>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {components.map((c) => (
          <div key={c.label}>
            <div className="flex justify-between text-xs">
              <span className="text-[#94A3B8]">{c.label}</span>
              <span className="font-medium text-[#F8FAFC] tabular-nums">{c.value}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#00D4FF] to-[#3478F6]"
                style={{ width: `${c.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
