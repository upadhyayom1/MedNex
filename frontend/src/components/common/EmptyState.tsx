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
  <div className="med-card flex flex-col items-center justify-center rounded-xl p-10 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#B6DCE0] bg-[#E4F1F3] text-[#07858A]">
      <Icon className="h-6 w-6" aria-hidden="true" />
    </div>
    <h3 className="mt-4 text-lg font-bold text-[#171717]">{title}</h3>
    <p className="mt-1.5 max-w-md text-sm text-[#666666]">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
