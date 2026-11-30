import { sendSuccess } from '../../common/response.js';
import { AuthService } from './auth.service.js';

export class AuthController {
  constructor(service = new AuthService()) {
    this.service = service;
  }

  extractMeta(req) {
    return {
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
      requestId: req.requestId,
    };
  }

  register = async (req, res) => {
    const body = req.validated.body;
    const result = await this.service.registerRanger(body, this.extractMeta(req));
    sendSuccess(req, res, result, 201);
  };

  registerDoctor = async (req, res) => {
    const body = req.validated.body;
    const result = await this.service.registerDoctor(body, this.extractMeta(req));
    sendSuccess(req, res, result, 201);
  };

  login = async (req, res) => {
    const body = req.validated.body;
    const result = await this.service.login(body, this.extractMeta(req));
    sendSuccess(req, res, result, 200);
  };

  refresh = async (req, res) => {
    const body = req.validated.body;
    const result = await this.service.rotateRefreshToken(body.refreshToken, this.extractMeta(req));
    sendSuccess(req, res, result, 200);
  };

  logout = async (req, res) => {
    const result = await this.service.logout(req.auth.userId, req.auth.sessionId, req.requestId);
    sendSuccess(req, res, result, 200);
  };
}
