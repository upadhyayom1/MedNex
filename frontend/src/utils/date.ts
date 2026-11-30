import { format, parseISO } from 'date-fns';

export function formatInTimezone(isoString: string, _timezone?: string, fmt = 'MMM d, h:mm a'): string {
  try {
    const date = parseISO(isoString);
    return format(date, fmt);
  } catch {
    return isoString;
  }
}

export function formatTimeOnly(isoString: string): string {
  return formatInTimezone(isoString, undefined, 'h:mm a');
}

export function formatDateOnly(isoString: string): string {
  return formatInTimezone(isoString, undefined, 'MMM d, yyyy');
}

export function createIdempotencyKey(prefix = 'rmc'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
