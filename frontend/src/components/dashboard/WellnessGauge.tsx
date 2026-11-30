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
    <div className="med-card-accent rounded-[20px] p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-[#F2F4EF]">Wellness Score</h3>
          <p className="text-xs text-[#9CA396]">Composite Morphin Telemetry</p>
        </div>
        <span className="rounded-full border border-[#A6C965]/35 bg-[#A6C965]/12 px-2.5 py-0.5 text-xs font-medium text-[#A6C965]">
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
              stroke="rgba(255, 255, 255, 0.08)"
              strokeWidth="10"
              fill="none"
            />
            <circle
              cx="70"
              cy="70"
              r={radius}
              stroke="url(#vitaWellnessGrad)"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
            <defs>
              <linearGradient id="vitaWellnessGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#A6C965" />
                <stop offset="100%" stopColor="#B9DC78" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute flex flex-col items-center">
            <span className="text-3xl font-semibold text-[#F2F4EF] tabular-nums">{clamped}</span>
            <span className="text-[11px] uppercase tracking-wider text-[#9CA396]">/ 100</span>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {components.map((c) => (
          <div key={c.label}>
            <div className="flex justify-between text-xs">
              <span className="text-[#9CA396]">{c.label}</span>
              <span className="font-medium text-[#F2F4EF] tabular-nums">{c.value}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1C2019]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#A6C965] to-[#B9DC78]"
                style={{ width: `${c.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
