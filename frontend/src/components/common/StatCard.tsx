import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  accent?: 'cyan' | 'blue' | 'success' | 'warning' | 'danger';
}

const ACCENT_STYLES = {
  cyan: 'text-[#07858A] bg-[#E4F1F3] border-[#B6DCE0]',
  blue: 'text-[#07858A] bg-[#E4F1F3] border-[#B6DCE0]',
  success: 'text-[#15803D] bg-[#ECFDF5] border-[#BBF7D0]',
  warning: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]',
  danger: 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'cyan',
}) => {
  return (
    <div className="med-card rounded-xl p-4 sm:p-5 transition-colors hover:border-[#07858A]/50">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#666666]">{label}</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#171717] tabular-nums">
            {value}
          </p>
          {subtext && <p className="mt-1 text-xs text-[#666666]">{subtext}</p>}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${ACCENT_STYLES[accent]}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
};
