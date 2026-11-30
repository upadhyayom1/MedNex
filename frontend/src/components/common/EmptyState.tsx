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
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#B7D9D7] bg-[#E8F3F2] text-[#0E7C7B]">
      <Icon className="h-6 w-6" aria-hidden="true" />
    </div>
    <h3 className="mt-4 font-serif-editorial text-lg font-semibold text-[#16302B]">{title}</h3>
    <p className="mt-1.5 max-w-md text-sm text-[#415953]">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
