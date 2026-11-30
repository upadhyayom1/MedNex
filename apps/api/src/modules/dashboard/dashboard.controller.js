import { sendSuccess } from '../../common/response.js';
import { DashboardService } from './dashboard.service.js';

export class DashboardController {
  constructor(service = new DashboardService()) {
    this.service = service;
  }

  getTodayDashboard = async (req, res) => {
    const data = await this.service.today(req.auth.userId);
    sendSuccess(req, res, data, 200);
  };

  getAdherence = async (req, res) => {
    const query = req.validated.query;
    const data = await this.service.adherence(req.auth.userId, query);
    sendSuccess(req, res, data, 200);
  };

  getSymptomTrends = async (req, res) => {
    const query = req.validated.query;
    const data = await this.service.symptomTrends(req.auth.userId, query);
    sendSuccess(req, res, data, 200);
  };
}
