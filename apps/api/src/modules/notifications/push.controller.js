import { sendSuccess } from '../../common/response.js';
import { PushService } from './push.service.js';

export class PushController {
  constructor(service = new PushService()) {
    this.service = service;
  }

  subscribePush = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.upsert(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 201);
  };

  unsubscribePush = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.remove(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, data, 200);
  };
}
