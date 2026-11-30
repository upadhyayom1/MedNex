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
  success: 'bg-[#E9F5EE] text-[#1F6E4A] border-[#BEE3CC]',
  warning: 'bg-[#FDF4E3] text-[#9A6314] border-[#F0D6A3]',
  danger: 'bg-[#FCECEC] text-[#B33A3A] border-[#F2BEBE]',
  info: 'bg-[#E8F3F2] text-[#0E7C7B] border-[#B7D9D7]',
  cyan: 'bg-[#E8F3F2] text-[#0E7C7B] border-[#B7D9D7]',
  neutral: 'bg-[#F3F1EC] text-[#415953] border-[#DFDAD0]',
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
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${VARIANT_CLASSES[variant]}`}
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
      return { label: 'Routine Care', variant: 'info', icon: 'clock' };
    case 'SELF_CARE':
      return { label: 'Self-Care', variant: 'success', icon: 'check' };
    default:
      return { label: 'Uncertain', variant: 'neutral', icon: 'none' };
  }
}

export const CancelIcon = XCircle;
