import { sendPaged, sendSuccess } from '../../common/response.js';
import { DoseScheduleService } from '../doses/dose-schedule.service.js';
import { CapsuleService } from './capsules.service.js';

export class CapsulesController {
  constructor(
    service = new CapsuleService(),
    scheduleService = new DoseScheduleService(),
  ) {
    this.service = service;
    this.scheduleService = scheduleService;
  }

  createCapsule = async (req, res) => {
    const body = req.validated.body;
    const result = await this.service.create(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, result, 201);
  };

  listCapsules = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth.userId, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  getCapsule = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.get(req.auth.userId, params.id);
    sendSuccess(req, res, data, 200);
  };

  updateCapsule = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.update(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  replaceSchedule = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.scheduleService.replace(
      req.auth.userId,
      params.id,
      body,
      req.requestId,
    );
    sendSuccess(req, res, data, 200);
  };

  pauseCapsule = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.pause(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  resumeCapsule = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.resume(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  archiveCapsule = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.archive(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getCapsuleExplanation = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.explain(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, data, 200);
  };
}
