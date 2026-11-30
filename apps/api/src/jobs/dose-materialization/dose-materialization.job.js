import { DoseScheduleService } from '../../modules/doses/dose-schedule.service.js';

export async function replenishDoseWindowsJob({ windowDays = 30 } = {}) {
  const scheduleService = new DoseScheduleService();
  return scheduleService.replenishRollingWindows(windowDays);
}
