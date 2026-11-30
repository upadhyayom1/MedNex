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

type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'cyan';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'bg-[#A6C965]/15 text-[#B9DC78] border-[#A6C965]/35',
  warning: 'bg-[#D4B46A]/15 text-[#D4B46A] border-[#D4B46A]/35',
  danger: 'bg-[#D17B72]/15 text-[#E59890] border-[#D17B72]/40',
  info: 'bg-[#8FA8B8]/15 text-[#8FA8B8] border-[#8FA8B8]/35',
  cyan: 'bg-[#A6C965]/15 text-[#A6C965] border-[#A6C965]/35',
  neutral: 'bg-[#1C2019] text-[#9CA396] border-white/10',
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
      return { label: 'Upcoming', variant: 'info', icon: 'clock' };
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
