import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
}) => (
  <div className="med-card flex flex-col items-center justify-center rounded-2xl p-10 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#00D4FF]/25 bg-[#00D4FF]/10 text-[#00D4FF]">
      <Icon className="h-6 w-6" aria-hidden="true" />
    </div>
    <h3 className="mt-4 font-display text-base font-semibold text-[#F8FAFC]">{title}</h3>
    <p className="mt-1.5 max-w-md text-sm text-[#94A3B8]">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
