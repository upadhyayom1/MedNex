import { sendPaged, sendSuccess } from '../../common/response.js';
import { NotificationService } from './notifications.service.js';

export class NotificationsController {
  constructor(service = new NotificationService()) {
    this.service = service;
  }

  listNotifications = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth.userId, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  markRead = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.markRead(req.auth.userId, params.id);
    sendSuccess(req, res, data, 200);
  };

  markAllRead = async (req, res) => {
    const data = await this.service.markAllRead(req.auth.userId);
    sendSuccess(req, res, data, 200);
  };
}
