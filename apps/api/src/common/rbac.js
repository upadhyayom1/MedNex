import { prisma } from '../config/prisma.js';
import { AppError } from './errors.js';

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) {
      throw AppError.unauthorized();
    }
    if (!allowedRoles.includes(req.auth.role)) {
      throw AppError.forbidden('Insufficient role permissions');
    }
    next();
  };
}

export async function requireVerifiedDoctor(req, _res, next) {
  if (!req.auth) {
    throw AppError.unauthorized();
  }
  if (req.auth.role !== 'DOCTOR') {
    throw AppError.forbidden('Doctor role required');
  }

  const profile = await prisma.doctorProfile.findUnique({
    where: { userId: req.auth.userId },
    select: { verificationStatus: true },
  });

  if (!profile || profile.verificationStatus !== 'VERIFIED') {
    throw AppError.forbidden('Doctor account is not verified');
  }

  next();
}

export function requireAdminScope(req, _res, next) {
  if (!req.auth) {
    throw AppError.unauthorized();
  }
  if (req.auth.role !== 'HEALTH_ADMIN') {
    throw AppError.forbidden('Health Admin operational access required');
  }
  next();
}
