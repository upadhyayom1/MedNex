import { sendPaged, sendSuccess } from '../../common/response.js';
import { ConsentService } from './consents.service.js';

export class ConsentsController {
  constructor(service = new ConsentService()) {
    this.service = service;
  }

  grantDoctorAccess = async (req, res) => {
    const body = req.validated.body;
    const grants = await this.service.grant(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, grants, 201);
  };

  replaceDoctorAccess = async (req, res) => {
    const { params, body } = req.validated;
    const result = await this.service.replaceDoctorAccess(req.auth.userId, params.id, body.scopes, req.requestId);
    sendSuccess(req, res, result);
  };

  listGrants = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.listForRanger(req.auth.userId, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  revokeGrant = async (req, res) => {
    const params = req.validated.params;
    const result = await this.service.revoke(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, result, 200);
  };
}
