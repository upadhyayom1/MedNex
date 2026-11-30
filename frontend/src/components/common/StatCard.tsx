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
  cyan: 'text-[#A6C965] bg-[#A6C965]/12 border-[#A6C965]/30',
  blue: 'text-[#8FA8B8] bg-[#8FA8B8]/12 border-[#8FA8B8]/30',
  success: 'text-[#B9DC78] bg-[#A6C965]/15 border-[#A6C965]/35',
  warning: 'text-[#D4B46A] bg-[#D4B46A]/12 border-[#D4B46A]/30',
  danger: 'text-[#E59890] bg-[#D17B72]/15 border-[#D17B72]/35',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'cyan',
}) => {
  return (
    <div className="med-card rounded-[20px] p-4 sm:p-5 transition-colors hover:border-[#A6C965]/35">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#9CA396]">{label}</p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-[#F2F4EF] tabular-nums">
            {value}
          </p>
          {subtext && <p className="mt-1 text-xs text-[#686F64]">{subtext}</p>}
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
