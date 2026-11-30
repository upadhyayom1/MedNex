import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  onDark?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, onDark = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
          onDark
            ? 'bg-[#07858A]/20 border-[#07858A]'
            : 'bg-[#E4F1F3] border-[#B6DCE0]'
        }`}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-[#07858A]"
        >
          <path
            d="M12 2.5L4.5 5.8V11.5C4.5 16.5 7.7 20.9 12 22.3C16.3 20.9 19.5 16.5 19.5 11.5V5.8L12 2.5Z"
            stroke={onDark ? '#2DD4BF' : '#07858A'}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M12 8V15M8.5 11.5H15.5"
            stroke={onDark ? '#FFFFFF' : '#171717'}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={`text-base font-extrabold tracking-tight ${
              onDark ? 'text-white' : 'text-[#171717]'
            }`}
          >
            RANGER <span className={onDark ? 'text-[#2DD4BF]' : 'text-[#07858A]'}>MED-CORE</span>
          </span>
        </div>
      )}
    </div>
  );
};
