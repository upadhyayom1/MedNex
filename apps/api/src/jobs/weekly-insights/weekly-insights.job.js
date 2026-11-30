import { InsightService } from '../../modules/insights/insights.service.js';

export async function runWeeklyInsightsJob(jobData = {}, deps = {}) {
  const service = deps.insightService ?? new InsightService();
  if (!jobData.rangerId || !jobData.weekStart) {
    return { skipped: true };
  }
  return service.generateWeeklyReport(jobData.rangerId, jobData.weekStart, jobData.requestId);
}
