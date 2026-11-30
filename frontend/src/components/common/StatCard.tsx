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
  cyan: 'text-[#0E7C7B] bg-[#E8F3F2] border-[#B7D9D7]',
  blue: 'text-[#0E7C7B] bg-[#E8F3F2] border-[#B7D9D7]',
  success: 'text-[#1F6E4A] bg-[#E9F5EE] border-[#BEE3CC]',
  warning: 'text-[#9A6314] bg-[#FDF4E3] border-[#F0D6A3]',
  danger: 'text-[#B33A3A] bg-[#FCECEC] border-[#F2BEBE]',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'cyan',
}) => {
  return (
    <div className="med-card rounded-2xl p-4 sm:p-5 transition-colors hover:border-[#0E7C7B]/40">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6A7F79]">{label}</p>
          <p className="mt-1.5 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B] tabular-nums">
            {value}
          </p>
          {subtext && <p className="mt-1 text-xs text-[#415953]">{subtext}</p>}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${ACCENT_STYLES[accent]}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
};
