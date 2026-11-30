import { sendPaged, sendSuccess } from '../../common/response.js';
import { InsightService } from './insights.service.js';

export class InsightsController {
  constructor(service = new InsightService()) {
    this.service = service;
  }

  listWeeklyInsights = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth.userId, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  getWeeklyInsight = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.getOrGenerate(req.auth.userId, params.weekStart);
    sendSuccess(req, res, data, data.queued ? 202 : 200);
  };

  regenerateWeeklyInsight = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.regenerate(req.auth.userId, params.weekStart, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getSymptomRiskInsight = async (req, res) => {
    const data = await this.service.symptomRisk(req.auth.userId, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getRoutineTips = async (req, res) => {
    const data = await this.service.routineTips(req.auth.userId, req.requestId);
    sendSuccess(req, res, data, 200);
  };
}
