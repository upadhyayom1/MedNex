import crypto from 'node:crypto';
import { hashPassword, sha256 } from '../../common/crypto.js';
import { AppError } from '../../common/errors.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { getRedis } from '../../config/redis.js';

const RESET_TTL_SECONDS = 30 * 60;

function resetKey(token) {
  return `auth:password-reset:${sha256(token)}`;
}

async function sendResetEmail(email, resetUrl) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.PASSWORD_RESET_FROM,
      to: [email],
      subject: 'Reset your MedNex password',
      text: `Use this link within 30 minutes to reset your password:\n\n${resetUrl}\n\nIf you did not request a reset, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Email delivery was rejected');
}

export class PasswordResetService {
  constructor(repo, sendEmail = sendResetEmail) {
    this.repo = repo;
    this.sendEmail = sendEmail;
  }

  async request(email, requestId) {
    if (!env.RESEND_API_KEY || !env.PASSWORD_RESET_FROM || !env.PASSWORD_RESET_URL) {
      throw AppError.integrationUnavailable('Password recovery email is unavailable');
    }
    const user = await this.repo.findUserByEmail(email);
    const token = crypto.randomBytes(32).toString('base64url');
    const key = resetKey(token);
    if (user?.status === 'ACTIVE' && user.passwordHash) {
      const url = new URL(env.PASSWORD_RESET_URL);
      url.hash = new URLSearchParams({ token }).toString();
      await getRedis().set(
        key, JSON.stringify({ userId: user.id, passwordVersion: sha256(user.passwordHash) }), 'EX', RESET_TTL_SECONDS,
      );
      void this.sendEmail(user.email, url.toString()).catch(() => {
        logger.warn({ requestId }, 'Password recovery email delivery failed');
      });
    } else {
      await getRedis().get(key);
    }
    return { message: 'If an active account exists, recovery instructions will be sent.' };
  }

  async reset({ token, password }) {
    const raw = await getRedis().getdel(resetKey(token));
    const invalid = () => AppError.badRequest('This password reset link has expired or has already been used');
    if (!raw) throw invalid();
    const { userId, passwordVersion } = JSON.parse(raw);
    const user = await this.repo.findUserById(userId);
    if (user?.status !== 'ACTIVE' || !user.passwordHash || sha256(user.passwordHash) !== passwordVersion) {
      throw invalid();
    }
    const passwordHash = await hashPassword(password);
    if (!await this.repo.resetPassword(userId, user.passwordHash, passwordHash)) throw invalid();
    return { reset: true };
  }
}
