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
  success: 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]',
  warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  danger: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  info: 'bg-[#E4F1F3] text-[#07858A] border-[#B6DCE0]',
  cyan: 'bg-[#E4F1F3] text-[#07858A] border-[#B6DCE0]',
  neutral: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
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
