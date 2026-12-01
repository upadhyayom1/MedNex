import { sendSuccess } from '../../common/response.js';
import { AuthRepository } from './auth.repository.js';
import { PasswordResetService } from './password-reset.service.js';
import { AuthService } from './auth.service.js';

export class AuthController {
  constructor(service = new AuthService(), passwordReset = new PasswordResetService(new AuthRepository())) {
    this.passwordReset = passwordReset;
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

  forgotPassword = async (req, res) => {
    const result = await this.passwordReset.request(req.validated.body.email, req.requestId);
    sendSuccess(req, res, result, 202);
  };

  resetPassword = async (req, res) => {
    sendSuccess(req, res, await this.passwordReset.reset(req.validated.body));
  };

  logout = async (req, res) => {
    const result = await this.service.logout(req.auth.userId, req.auth.sessionId, req.requestId);
    sendSuccess(req, res, result, 200);
  };
}
