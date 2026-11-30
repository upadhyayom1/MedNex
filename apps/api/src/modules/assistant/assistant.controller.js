import { sendPaged, sendSuccess } from '../../common/response.js';
import { AssistantService } from './assistant.service.js';

export class AssistantController {
  constructor(service = new AssistantService()) {
    this.service = service;
  }

  createConversation = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.createConversation(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 201);
  };

  listConversations = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth.userId, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  listMessages = async (req, res) => {
    const params = req.validated.params;
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.listMessages(
      req.auth.userId,
      params.id,
      query,
    );
    sendPaged(req, res, items, nextCursor, 200);
  };

  sendMessage = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.respond(req.auth.userId, params.id, body.content, req.requestId);
    sendSuccess(req, res, data, 201);
  };

  deleteConversation = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.delete(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, data, 200);
  };
}
