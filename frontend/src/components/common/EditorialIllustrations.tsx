import React from 'react';

export const MorningWellnessIllustration: React.FC<{ className?: string }> = ({
  className = 'w-28 h-24',
}) => (
  <svg viewBox="0 0 140 110" fill="none" className={className} aria-hidden="true">
    <rect x="6" y="8" width="128" height="94" rx="18" fill="#E8F3F2" />
    <circle cx="96" cy="36" r="18" fill="#F6D58E" />
    <path
      d="M16 88C28 66 52 56 76 62C98 67 114 78 126 88"
      stroke="#0E7C7B"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <path
      d="M44 76C44 58 56 44 70 44C68 58 58 70 44 76Z"
      fill="#1F6E4A"
      fillOpacity="0.22"
      stroke="#1F6E4A"
      strokeWidth="1.75"
    />
    <path
      d="M44 76C58 72 68 62 72 48"
      stroke="#1F6E4A"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <circle cx="38" cy="32" r="5" fill="#B7D9D7" />
  </svg>
);

export const ClinicianCareIllustration: React.FC<{ className?: string }> = ({
  className = 'w-24 h-20',
}) => (
  <svg viewBox="0 0 120 100" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="6" width="112" height="88" rx="16" fill="#EEF4EE" />
    <circle cx="60" cy="38" r="14" fill="#FFFFFF" stroke="#0E7C7B" strokeWidth="2" />
    <path
      d="M34 80C36 64 47 56 60 56C73 56 84 64 86 80"
      fill="#FFFFFF"
      stroke="#0E7C7B"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path d="M60 32V44M54 38H66" stroke="#1F6E4A" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
