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
  cyan: 'text-[#00D4FF] bg-[#00D4FF]/10 border-[#00D4FF]/25',
  blue: 'text-[#60A5FA] bg-[#3478F6]/10 border-[#3478F6]/25',
  success: 'text-[#4ADE80] bg-[#22C55E]/10 border-[#22C55E]/25',
  warning: 'text-[#FBBF24] bg-[#F59E0B]/10 border-[#F59E0B]/25',
  danger: 'text-[#F87171] bg-[#EF4444]/10 border-[#EF4444]/25',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'cyan',
}) => {
  return (
    <div className="med-card rounded-2xl p-4 sm:p-5 transition-colors hover:border-[#00D4FF]/30">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#94A3B8]">{label}</p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] tabular-nums">
            {value}
          </p>
          {subtext && <p className="mt-1 text-xs text-[#94A3B8]">{subtext}</p>}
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
