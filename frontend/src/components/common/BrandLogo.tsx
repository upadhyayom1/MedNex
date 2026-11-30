import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#A6C965]/12 border border-[#A6C965]/40 shadow-[0_0_18px_rgba(166,201,101,0.18)]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-[#A6C965]"
        >
          <path
            d="M12 2L4 5.5V11.5C4 16.8 7.4 21.5 12 23C16.6 21.5 20 16.8 20 11.5V5.5L12 2Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M12 7.5V15.5M8 11.5H16"
            stroke="#F2F4EF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="11.5" r="5.5" stroke="#A6C965" strokeOpacity="0.35" strokeWidth="1" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-tight">
          <span className="text-[11px] font-semibold tracking-[0.26em] uppercase text-[#F2F4EF]">
            RANGER <span className="text-[#A6C965]">MED-CORE</span>
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#686F64]">
            VITA Telemetry OS
          </span>
        </div>
      )}
    </div>
  );
};
