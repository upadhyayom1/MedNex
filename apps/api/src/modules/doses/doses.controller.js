import { sendPaged, sendSuccess } from '../../common/response.js';
import { DoseService } from './doses.service.js';

export class DosesController {
  constructor(service = new DoseService()) {
    this.service = service;
  }

  getTodayDoses = async (req, res) => {
    const data = await this.service.today(req.auth.userId);
    sendSuccess(req, res, data, 200);
  };

  listDoses = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth.userId, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  getDose = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.get(req.auth.userId, params.id);
    sendSuccess(req, res, data, 200);
  };

  markTaken = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.markTaken(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  skipDose = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.skip(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  correctDose = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.correct(req.auth, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getCapsuleHistory = async (req, res) => {
    const params = req.validated.params;
    const query = req.validated.query;
    const { capsule, items, nextCursor } = await this.service.history(
      req.auth.userId,
      params.id,
      query,
    );
    sendSuccess(req, res, { capsule, occurrences: items }, 200, { nextCursor });
  };
}
