import React, { useMemo, useState } from 'react';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
  addMonths,
} from 'date-fns';
import { Calendar as CalendarIcon, CheckCircle2, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { CalendarEvent, CalendarEventType } from '@/types';
import { Modal } from '@/components/common/Modal';
import { formatInTimezone } from '@/utils/date';
import { toast } from 'sonner';

const EVENT_COLORS: Record<CalendarEventType, string> = {
  CAPSULE: 'bg-[#00D4FF]/15 text-[#00D4FF] border-[#00D4FF]/35',
  APPOINTMENT: 'bg-[#3478F6]/20 text-[#93C5FD] border-[#3478F6]/40',
  MISSED_DOSE: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/40',
  REMINDER: 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35',
};

export const CalendarPage: React.FC = () => {
  const { calendarEvents, googleCalendarConnected, setGoogleCalendarConnected } = useAppData();
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentDate));
    const end = endOfWeek(endOfMonth(currentDate));
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [currentDate]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(currentDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [currentDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
            Morphin Grid Calendar
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Unified schedule of Power Capsules, clinical appointments, and reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setGoogleCalendarConnected(!googleCalendarConnected);
              toast.success(
                googleCalendarConnected
                  ? 'Google Calendar disconnected'
                  : 'Google Calendar synced'
              );
            }}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              googleCalendarConnected
                ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#4ADE80]'
                : 'border-slate-700 bg-[#101827] text-[#94A3B8]'
            }`}
          >
            {googleCalendarConnected ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {googleCalendarConnected ? 'Google Calendar Synced' : 'Connect Google Calendar'}
          </button>

          <div className="inline-flex rounded-xl border border-slate-800 bg-[#101827] p-1">
            {(['month', 'week', 'day'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                  view === v ? 'bg-[#00D4FF]/15 text-[#00D4FF]' : 'text-[#94A3B8]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Navigation & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 med-card rounded-2xl p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentDate((d) => subMonths(d, 1))}
            className="rounded-lg border border-slate-700 p-1.5 text-[#94A3B8] hover:text-[#F8FAFC]"
            aria-label="Previous period"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-display text-sm font-semibold text-[#F8FAFC] min-w-[140px] text-center">
            {format(currentDate, 'MMMM yyyy')}
          </span>
          <button
            type="button"
            onClick={() => setCurrentDate((d) => addMonths(d, 1))}
            className="rounded-lg border border-slate-700 p-1.5 text-[#94A3B8] hover:text-[#F8FAFC]"
            aria-label="Next period"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentDate(new Date())}
            className="ml-2 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
          >
            Today
          </button>
        </div>

        <div className="flex flex-wrap gap-3 text-[11px]">
          <span className="flex items-center gap-1.5 text-[#00D4FF]">
            <span className="h-2 w-2 rounded-full bg-[#00D4FF]" /> Capsule
          </span>
          <span className="flex items-center gap-1.5 text-[#93C5FD]">
            <span className="h-2 w-2 rounded-full bg-[#3478F6]" /> Appointment
          </span>
          <span className="flex items-center gap-1.5 text-[#FCA5A5]">
            <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Missed
          </span>
          <span className="flex items-center gap-1.5 text-[#FDE68A]">
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> Reminder
          </span>
        </div>
      </div>

      {/* Calendar Body */}
      {view === 'month' && (
        <div className="med-card rounded-2xl p-4 overflow-x-auto">
          <div className="grid grid-cols-7 gap-2 min-w-[680px]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="pb-2 text-center text-xs font-semibold text-[#94A3B8]">
                {d}
              </div>
            ))}
            {monthDays.map((day) => {
              const dayEvents = calendarEvents.filter((ev) =>
                isSameDay(parseISO(ev.start), day)
              );
              const isToday = isSameDay(day, new Date());
              const inMonth = isSameMonth(day, currentDate);
              return (
                <div
                  key={day.toISOString()}
                  className={`min-h-[96px] rounded-xl border p-2 ${
                    isToday
                      ? 'border-[#00D4FF]/50 bg-[#00D4FF]/5'
                      : 'border-slate-800 bg-[#0B1220]/60'
                  } ${inMonth ? '' : 'opacity-45'}`}
                >
                  <p className="text-right font-mono text-xs text-[#94A3B8]">
                    {format(day, 'd')}
                  </p>
                  <div className="mt-1 space-y-1">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium ${EVENT_COLORS[ev.type]}`}
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const dayEvents = calendarEvents.filter((ev) =>
              isSameDay(parseISO(ev.start), day)
            );
            return (
              <div key={day.toISOString()} className="med-card rounded-2xl p-3 space-y-2">
                <p className="text-xs font-semibold text-[#00D4FF]">
                  {format(day, 'EEE, MMM d')}
                </p>
                {dayEvents.length === 0 ? (
                  <p className="text-[11px] text-[#64748B]">No events</p>
                ) : (
                  dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className={`block w-full rounded-lg border p-2 text-left text-xs ${EVENT_COLORS[ev.type]}`}
                    >
                      {ev.title}
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {view === 'day' && (
        <div className="med-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
            <CalendarIcon className="h-4 w-4 text-[#00D4FF]" />
            <span>Agenda for {format(currentDate, 'EEEE, MMMM d, yyyy')}</span>
          </div>
          {calendarEvents
            .filter((ev) => isSameDay(parseISO(ev.start), currentDate))
            .map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => setSelectedEvent(ev)}
                className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left ${EVENT_COLORS[ev.type]}`}
              >
                <span className="text-sm font-medium">{ev.title}</span>
                <span className="font-mono text-xs">{formatInTimezone(ev.start)}</span>
              </button>
            ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.title || 'Event Details'}
        subtitle={selectedEvent ? formatInTimezone(selectedEvent.start) : undefined}
      >
        {selectedEvent && (
          <div className="space-y-3 text-sm text-[#94A3B8]">
            <p>{selectedEvent.details || 'Scheduled Morphin Grid health event.'}</p>
            <div className="rounded-xl border border-slate-800 bg-[#0B1220] p-3 text-xs font-mono">
              Type: {selectedEvent.type} • Status: {selectedEvent.status}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
