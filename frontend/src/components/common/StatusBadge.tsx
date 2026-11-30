import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  SkipForward,
  XCircle,
} from 'lucide-react';

type BadgeVariant =
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral'
  | 'cyan';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/35',
  warning: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35',
  danger: 'bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/40',
  info: 'bg-[#3478F6]/15 text-[#60A5FA] border-[#3478F6]/35',
  cyan: 'bg-[#00D4FF]/15 text-[#00D4FF] border-[#00D4FF]/35',
  neutral: 'bg-slate-800/80 text-[#94A3B8] border-slate-700',
};

interface StatusBadgeProps {
  label: string;
  variant?: BadgeVariant;
  icon?: 'check' | 'clock' | 'warning' | 'danger' | 'skip' | 'pause' | 'none';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  variant = 'neutral',
  icon = 'none',
}) => {
  const Icon =
    icon === 'check'
      ? CheckCircle2
      : icon === 'clock'
      ? Clock
      : icon === 'warning'
      ? AlertTriangle
      : icon === 'danger'
      ? AlertOctagon
      : icon === 'skip'
      ? SkipForward
      : icon === 'pause'
      ? PauseCircle
      : null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${VARIANT_CLASSES[variant]}`}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
};

export function doseStatusBadgeProps(status: string): StatusBadgeProps {
  switch (status) {
    case 'TAKEN':
      return { label: 'Taken', variant: 'success', icon: 'check' };
    case 'UPCOMING':
      return { label: 'Upcoming', variant: 'cyan', icon: 'clock' };
    case 'SNOOZED':
      return { label: 'Snoozed', variant: 'info', icon: 'clock' };
    case 'OVERDUE':
      return { label: 'Overdue', variant: 'warning', icon: 'warning' };
    case 'SKIPPED':
      return { label: 'Skipped', variant: 'neutral', icon: 'skip' };
    case 'MISSED':
      return { label: 'Missed', variant: 'danger', icon: 'danger' };
    default:
      return { label: status, variant: 'neutral' };
  }
}

export function urgencyBadgeProps(urgency: string): StatusBadgeProps {
  switch (urgency) {
    case 'EMERGENCY':
      return { label: 'Emergency', variant: 'danger', icon: 'danger' };
    case 'URGENT':
      return { label: 'Urgent Care', variant: 'warning', icon: 'warning' };
    case 'ROUTINE':
      return { label: 'Routine', variant: 'info', icon: 'clock' };
    case 'SELF_CARE':
      return { label: 'Self-Care', variant: 'success', icon: 'check' };
    default:
      return { label: 'Uncertain', variant: 'neutral', icon: 'none' };
  }
}

export const CancelIcon = XCircle;
