import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00D4FF]/20 to-[#3478F6]/20 border border-[#00D4FF]/40 shadow-[0_0_16px_rgba(0,212,255,0.18)]">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-[#00D4FF]"
        >
          <path
            d="M12 2L4 5.5V11.5C4 16.8 7.4 21.5 12 23C16.6 21.5 20 16.8 20 11.5V5.5L12 2Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M12 7.5V15.5M8 11.5H16"
            stroke="#F8FAFC"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="11.5" r="5.5" stroke="#3478F6" strokeOpacity="0.45" strokeWidth="1" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-tight">
          <span className="font-display text-sm font-bold tracking-wider text-[#F8FAFC]">
            RANGER <span className="text-[#00D4FF]">MED-CORE</span>
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#94A3B8]">
            Command Center
          </span>
        </div>
      )}
    </div>
  );
};
