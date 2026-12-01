import React from 'react';

interface WellnessGaugeProps {
  score: number | null;
  status: string;
  components: { label: string; value: number }[];
}

export const WellnessGauge: React.FC<WellnessGaugeProps> = ({ score, status, components }) => {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score ?? 0));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="med-card rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="editorial-kicker">Daily Balance</span>
          <h3 className="mt-0.5 text-lg font-bold text-[#171717]">Wellness Summary</h3>
        </div>
        <span className="rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#15803D]">
          {status}
        </span>
      </div>

      <div className="my-5 flex items-center justify-center">
        <div className="relative flex h-36 w-36 items-center justify-center">
          <svg
            className="h-36 w-36 -rotate-90"
            viewBox="0 0 140 140"
            aria-label={score === null ? 'Insufficient data for a wellness score' : `Wellness score ${clamped} out of 100`}
          >
            <circle cx="70" cy="70" r={radius} stroke="#E5E8E8" strokeWidth="10" fill="none" />
            <circle
              cx="70"
              cy="70"
              r={radius}
              stroke="#07858A"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <span className="text-3xl font-extrabold text-[#171717] tabular-nums">{score === null ? '—' : clamped}</span>
            <span className="text-[11px] font-medium text-[#666666]">out of 100</span>
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-[#E5E8E8] pt-4">
        {components.map((c) => (
          <div key={c.label}>
            <div className="flex justify-between text-xs">
              <span className="text-[#666666] font-medium">{c.label}</span>
              <span className="font-semibold text-[#171717] tabular-nums">{c.value}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F4F4]">
              <div className="h-full rounded-full bg-[#07858A]" style={{ width: `${c.value}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
