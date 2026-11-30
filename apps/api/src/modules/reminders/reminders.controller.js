import { sendSuccess } from '../../common/response.js';
import { ReminderService } from './reminders.service.js';

export class RemindersController {
  constructor(service = new ReminderService()) {
    this.service = service;
  }

  snoozeReminder = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.snooze(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getReminderSettings = async (req, res) => {
    const data = await this.service.getSettings(req.auth.userId);
    sendSuccess(req, res, data, 200);
  };

  updateReminderSettings = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.updateSettings(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };
}
