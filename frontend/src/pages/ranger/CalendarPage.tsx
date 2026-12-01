import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfDay,
  startOfDay,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { Calendar as CalendarIcon, CheckCircle2, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { CalendarEvent, CalendarEventType } from '@/types';
import { Modal } from '@/components/common/Modal';
import { formatInTimezone } from '@/utils/date';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { doseService } from '@/services/api';
import { useQuery } from '@tanstack/react-query';

const EVENT_COLORS: Record<CalendarEventType, string> = {
  CAPSULE: 'bg-[#E4F1F3] text-[#07858A] border-[#B6DCE0]',
  APPOINTMENT: 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]',
  MISSED_DOSE: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  REMINDER: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
};

export const CalendarPage: React.FC = () => {
  const { user, isDemoSession } = useAuth();
  const { calendarEvents: demoEvents, appointments, googleCalendarConnected, setGoogleCalendarConnected, syncGoogleCalendar, completeCalendarConnection } = useAppData();
  const handledCallback = useRef(false);
  useEffect(() => {
    if (isDemoSession || handledCallback.current) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (!code && !params.has('error')) return;
    handledCallback.current = true;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (code && state) void completeCalendarConnection(code, state);
    else toast.error('Google Calendar authorization was declined.');
  }, [completeCalendarConnection, isDemoSession]);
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

  const from = startOfDay(monthDays[0]).toISOString();
  const to = endOfDay(monthDays[monthDays.length - 1]).toISOString();
  const { data: calendarDoses = [] } = useQuery({
    queryKey: ['health', user?.id, 'calendar', from, to],
    enabled: !isDemoSession,
    queryFn: () => doseService.list(from, to),
  });
  const calendarEvents: CalendarEvent[] = isDemoSession ? demoEvents : [
    ...calendarDoses.map((dose): CalendarEvent => ({
      id: dose.id, title: dose.capsuleName, type: dose.status === 'MISSED' ? 'MISSED_DOSE' : 'CAPSULE',
      start: dose.scheduledAt, status: dose.status, editable: false, details: `${dose.dosage} • ${dose.strength}`,
    })),
    ...appointments.map((appointment): CalendarEvent => ({
      id: appointment.id, title: appointment.doctorName, type: 'APPOINTMENT', start: appointment.dateTime,
      end: appointment.endTime, status: appointment.status, editable: false, details: appointment.reason,
    })),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E8E8] pb-5">
        <div>
          <span className="editorial-kicker">Schedules & Sync</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            Health & Medication Calendar
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            View capsule doses, clinical visits, and Google Calendar synchronization in one schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void (googleCalendarConnected ? syncGoogleCalendar() : setGoogleCalendarConnected(true))}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold ${
              googleCalendarConnected
                ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]'
                : 'border-[#D1D5DB] bg-white text-[#666666]'
            }`}
          >
            {googleCalendarConnected ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {googleCalendarConnected ? 'Sync Google Calendar' : 'Connect Google Calendar'}
          </button>

          <div className="inline-flex rounded-full border border-[#E5E8E8] bg-white p-1">
            {(['month', 'week', 'day'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${
                  view === v ? 'bg-[#07858A] text-white' : 'text-[#666666]'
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
            onClick={() => setCurrentDate((d) => view === 'month' ? subMonths(d, 1) : addDays(d, view === 'week' ? -7 : -1))}
            className="rounded-full border border-[#E5E8E8] p-1.5 text-[#666666] hover:text-[#171717]"
            aria-label="Previous period"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-serif-editorial text-base font-semibold text-[#171717] min-w-[140px] text-center">
            {format(currentDate, 'MMMM yyyy')}
          </span>
          <button
            type="button"
            onClick={() => setCurrentDate((d) => view === 'month' ? addMonths(d, 1) : addDays(d, view === 'week' ? 7 : 1))}
            className="rounded-full border border-[#E5E8E8] p-1.5 text-[#666666] hover:text-[#171717]"
            aria-label="Next period"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentDate(new Date())}
            className="ml-2 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#171717]"
          >
            Today
          </button>
        </div>

        <div className="flex flex-wrap gap-3 text-xs font-medium text-[#666666]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#07858A]" /> Capsule
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#15803D]" /> Appointment
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B91C1C]" /> Missed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B45309]" /> Reminder
          </span>
        </div>
      </div>

      {/* Calendar Views */}
      {view === 'month' && (
        <div className="med-card rounded-2xl p-4 overflow-x-auto">
          <div className="grid grid-cols-7 gap-2 min-w-[680px]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="pb-2 text-center text-xs font-bold uppercase tracking-wider text-[#666666]">
                {d}
              </div>
            ))}
            {monthDays.map((day) => {
              const dayEvents = calendarEvents.filter((ev) => isSameDay(parseISO(ev.start), day));
              const isToday = isSameDay(day, new Date());
              const inMonth = isSameMonth(day, currentDate);
              return (
                <div
                  key={day.toISOString()}
                  className={`min-h-[96px] rounded-xl border p-2 ${
                    isToday
                      ? 'border-[#07858A] bg-[#E4F1F3]/40'
                      : 'border-[#E5E8E8] bg-[#FFFFFF]'
                  } ${inMonth ? '' : 'opacity-45'}`}
                >
                  <p className="text-right text-xs font-semibold text-[#666666]">
                    {format(day, 'd')}
                  </p>
                  <div className="mt-1 space-y-1">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className={`block w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[10px] font-semibold ${EVENT_COLORS[ev.type]}`}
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
            const dayEvents = calendarEvents.filter((ev) => isSameDay(parseISO(ev.start), day));
            return (
              <div key={day.toISOString()} className="med-card rounded-2xl p-3 space-y-2">
                <p className="text-xs font-bold text-[#07858A]">{format(day, 'EEE, MMM d')}</p>
                {dayEvents.length === 0 ? (
                  <p className="text-[11px] text-[#666666]">No scheduled events</p>
                ) : (
                  dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className={`block w-full rounded-lg border p-2 text-left text-xs font-semibold ${EVENT_COLORS[ev.type]}`}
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
          <div className="flex items-center gap-2 text-sm font-semibold text-[#171717]">
            <CalendarIcon className="h-4 w-4 text-[#07858A]" />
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
                <span className="text-sm font-semibold">{ev.title}</span>
                <span className="text-xs">{formatInTimezone(ev.start)}</span>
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
          <div className="space-y-3 text-sm text-[#666666]">
            <p>{selectedEvent.details || 'Scheduled health event.'}</p>
            <div className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-3 text-xs font-semibold text-[#07858A]">
              Type: {selectedEvent.type} • Status: {selectedEvent.status}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
