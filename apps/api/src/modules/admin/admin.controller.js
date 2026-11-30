import { sendPaged, sendSuccess } from '../../common/response.js';
import { AdminService } from './admin.service.js';

export class AdminController {
  constructor(service = new AdminService()) {
    this.service = service;
  }

  listUsers = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.listUsers(query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  setUserStatus = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.setStatus(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  verifyDoctor = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.verifyDoctor(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getJobHealth = async (req, res) => {
    const data = await this.service.jobHealth();
    sendSuccess(req, res, data, 200);
  };

  listAudit = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.listAudit(query);
    sendPaged(req, res, items, nextCursor, 200);
  };
}
