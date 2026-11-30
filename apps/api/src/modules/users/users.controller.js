import { sendPaged, sendSuccess } from '../../common/response.js';
import { AuthService } from '../auth/auth.service.js';
import { UserService } from './users.service.js';

export class UsersController {
  constructor(userService = new UserService(), authService = new AuthService()) {
    this.userService = userService;
    this.authService = authService;
  }

  getMe = async (req, res) => {
    const profile = await this.userService.getMe(req.auth.userId);
    sendSuccess(req, res, profile, 200);
  };

  updateMe = async (req, res) => {
    const body = req.validated.body;
    const updated = await this.userService.updateProfile(
      req.auth.userId,
      req.auth.role,
      body,
      req.requestId,
    );
    sendSuccess(req, res, updated, 200);
  };

  listSessions = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.authService.listSessions({
      userId: req.auth.userId,
      currentSessionId: req.auth.sessionId,
      limit: query.limit,
      cursor: query.cursor,
    });
    sendPaged(req, res, items, nextCursor, 200);
  };

  revokeSession = async (req, res) => {
    const params = req.validated.params;
    const result = await this.authService.revokeSession(
      req.auth.userId,
      params.id,
      req.requestId,
    );
    sendSuccess(req, res, result, 200);
  };
}
