import { prisma } from '../config/prisma.js';
import { verifyAccessToken } from './crypto.js';
import { AppError } from './errors.js';

export async function requireAuth(req, _res, next) {
  const header = req.header('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    throw AppError.unauthorized('Missing or malformed Authorization header');
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw AppError.unauthorized('Missing access token');
  }

  let claims;
  try {
    claims = await verifyAccessToken(token);
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }

  const session = await prisma.userSession.findUnique({
    where: { id: claims.sid },
    select: {
      id: true,
      userId: true,
      revokedAt: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          role: true,
          status: true,
        },
      },
    },
  });

  if (
    !session ||
    session.userId !== claims.sub ||
    session.revokedAt !== null ||
    session.expiresAt <= new Date() ||
    session.user.status !== 'ACTIVE'
  ) {
    throw AppError.unauthorized('Session is inactive or revoked');
  }

  req.auth = {
    userId: session.user.id,
    sessionId: session.id,
    role: session.user.role,
  };

  next();
}
