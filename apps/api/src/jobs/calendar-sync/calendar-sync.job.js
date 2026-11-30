import { CalendarService } from '../../modules/calendar/calendar.service.js';

export async function runCalendarSyncJob(jobData = {}, deps = {}) {
  const calendarService = deps.calendarService ?? new CalendarService();
  if (jobData.userId) {
    return calendarService.syncChangedEvents(jobData.userId);
  }
  return calendarService.reconcile();
}
