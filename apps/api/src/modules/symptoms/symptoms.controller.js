import { sendPaged, sendSuccess } from '../../common/response.js';
import { SymptomService } from './symptoms.service.js';

export class SymptomsController {
  constructor(service = new SymptomService()) {
    this.service = service;
  }

  createSymptom = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.create(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 201);
  };

  listSymptoms = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  getSymptom = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.get(req.auth, params.id);
    sendSuccess(req, res, data, 200);
  };

  updateSymptom = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.update(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  deleteSymptom = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.softDelete(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  checkSymptoms = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.assess(req.auth.userId, body.entryIds, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getAssessment = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.getAssessment(req.auth, params.id);
    sendSuccess(req, res, data, 200);
  };
}
