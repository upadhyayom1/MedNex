import { prisma } from '../config/prisma.js';
import { AppError } from './errors.js';

/**
 * Enforces that the authenticated Ranger owns the target resource.
 * Returns 403 for non-Ranger roles, and 404 when the resource does not exist or belongs to another Ranger.
 */
export function requireRangerOwner(resolveOwnerId) {
  return async (req, _res, next) => {
    if (!req.auth) {
      throw AppError.unauthorized();
    }
    if (req.auth.role !== 'RANGER') {
      throw AppError.forbidden('Ranger role required');
    }

    const ownerId = await resolveOwnerId(req);
    if (!ownerId || ownerId !== req.auth.userId) {
      throw AppError.notFound('Resource not found');
    }

    next();
  };
}

export async function hasActiveCareGrant(rangerId, doctorId, scope) {
  const now = new Date();
  const grant = await prisma.careGrant.findFirst({
    where: {
      rangerId,
      doctorId,
      scope,
      revokedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    select: { id: true },
  });
  return grant !== null;
}

/**
 * Enforces that an authenticated, verified Doctor holds an active CareGrant
 * for the requested scope on the target Ranger.
 */
export function requireDoctorGrant(requiredScope, resolveRangerId) {
  return async (req, _res, next) => {
    if (!req.auth) {
      throw AppError.unauthorized();
    }
    if (req.auth.role !== 'DOCTOR') {
      throw AppError.forbidden('Doctor role required');
    }

    const doctorProfile = await prisma.doctorProfile.findUnique({
      where: { userId: req.auth.userId },
      select: { verificationStatus: true },
    });
    if (!doctorProfile || doctorProfile.verificationStatus !== 'VERIFIED') {
      throw AppError.forbidden('Doctor account is not verified');
    }

    const rangerId = await resolveRangerId(req);
    const granted = await hasActiveCareGrant(rangerId, req.auth.userId, requiredScope);
    if (!granted) {
      throw AppError.forbidden(`Active CareGrant for scope ${requiredScope} is required`);
    }

    next();
  };
}
