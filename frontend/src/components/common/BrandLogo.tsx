import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F3F2] border border-[#B7D9D7]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-[#0E7C7B]"
        >
          <path
            d="M12 2.5L4.5 5.8V11.5C4.5 16.5 7.7 20.9 12 22.3C16.3 20.9 19.5 16.5 19.5 11.5V5.8L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M12 8V15M8.5 11.5H15.5"
            stroke="#16302B"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-tight">
          <span className="font-serif-editorial text-lg font-semibold text-[#16302B]">
            Ranger <span className="text-[#0E7C7B]">MED-CORE</span>
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6A7F79]">
            Personal Health Companion
          </span>
        </div>
      )}
    </div>
  );
};
