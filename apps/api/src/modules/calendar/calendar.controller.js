import { sendSuccess } from '../../common/response.js';
import { CalendarService } from './calendar.service.js';

export class CalendarController {
  constructor(service = new CalendarService()) {
    this.service = service;
  }

  listProviders = async (req, res) => {
    const data = this.service.providers();
    sendSuccess(req, res, data, 200);
  };

  startOAuth = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.startOAuth(req.auth.userId, params.provider);
    sendSuccess(req, res, data, 200);
  };

  completeOAuth = async (req, res) => {
    const params = req.validated.params;
    const query = req.validated.query;
    const data = await this.service.completeOAuth(params.provider, query, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getConnection = async (req, res) => {
    const data = await this.service.getConnection(req.auth.userId);
    sendSuccess(req, res, data, 200);
  };

  disconnectCalendar = async (req, res) => {
    const query = req.validated.query;
    const data = await this.service.disconnect(req.auth.userId, query, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  updateCalendarPreferences = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.setPreferences(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  syncCalendar = async (req, res) => {
    const data = await this.service.enqueueSync(req.auth.userId, req.requestId);
    sendSuccess(req, res, data, 202);
  };

  exportIcs = async (req, res) => {
    const query = req.validated.query;
    const icsContent = await this.service.exportIcs(req.auth.userId, query);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mednex-schedule.ics"');
    res.status(200).send(icsContent);
  };
}
