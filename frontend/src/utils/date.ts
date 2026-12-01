import { format, parseISO } from 'date-fns';

export function formatInTimezone(isoString: string, timezone?: string, fmt = 'MMM d, h:mm a'): string {
  try {
    const date = parseISO(isoString);
    if (timezone && fmt === 'MMM d, h:mm a') {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: timezone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
      }).format(date);
    }
    return format(date, fmt);
  } catch {
    return isoString;
  }
}

export function localDateInput(date = new Date(), timezone?: string): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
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
