import React from 'react';

interface WellnessGaugeProps {
  score: number;
  status: string;
  components: { label: string; value: number }[];
}

export const WellnessGauge: React.FC<WellnessGaugeProps> = ({ score, status, components }) => {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="med-card rounded-2xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="editorial-kicker">Daily Balance</span>
          <h3 className="mt-0.5 font-serif-editorial text-xl font-semibold text-[#16302B]">
            Wellness Summary
          </h3>
        </div>
        <span className="rounded-full border border-[#BEE3CC] bg-[#E9F5EE] px-2.5 py-0.5 text-xs font-semibold text-[#1F6E4A]">
          {status}
        </span>
      </div>

      <div className="my-5 flex items-center justify-center">
        <div className="relative flex h-36 w-36 items-center justify-center">
          <svg
            className="h-36 w-36 -rotate-90"
            viewBox="0 0 140 140"
            aria-label={`Wellness score ${clamped} out of 100`}
          >
            <circle
              cx="70"
              cy="70"
              r={radius}
              stroke="#E5E0D5"
              strokeWidth="10"
              fill="none"
            />
            <circle
              cx="70"
              cy="70"
              r={radius}
              stroke="#0E7C7B"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <span className="font-serif-editorial text-3xl font-semibold text-[#16302B] tabular-nums">
              {clamped}
            </span>
            <span className="text-[11px] font-medium text-[#6A7F79]">out of 100</span>
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-[#E5E0D5] pt-4">
        {components.map((c) => (
          <div key={c.label}>
            <div className="flex justify-between text-xs">
              <span className="text-[#415953] font-medium">{c.label}</span>
              <span className="font-semibold text-[#16302B] tabular-nums">{c.value}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#F3F1EC]">
              <div
                className="h-full rounded-full bg-[#0E7C7B]"
                style={{ width: `${c.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
