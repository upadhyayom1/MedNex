import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { UsersRepository } from './users.repository.js';

const timezoneListeners = [];

export function registerTimezoneChangeListener(listener) {
  timezoneListeners.push(listener);
}

export class UserService {
  constructor(repo = new UsersRepository()) {
    this.repo = repo;
  }

  async getMe(userId) {
    const user = await this.repo.findUserWithProfile(userId);
    if (!user) {
      throw AppError.notFound('User not found');
    }

    const profile =
      user.role === 'RANGER' && user.rangerProfile
        ? {
            displayName: user.rangerProfile.displayName,
            timezone: user.rangerProfile.timezone,
            birthYear: user.rangerProfile.birthYear,
            notificationPreferences: user.rangerProfile.notificationPreferences,
            consentFlags: user.rangerProfile.consentFlags,
          }
        : user.role === 'DOCTOR' && user.doctorProfile
          ? {
              name: user.doctorProfile.name,
              specialization: user.doctorProfile.specialization,
              licenseId: user.doctorProfile.licenseId,
              clinicName: user.doctorProfile.clinicName,
              clinicCity: user.doctorProfile.clinicCity,
              clinicAddress: user.doctorProfile.clinicAddress,
              verificationStatus: user.doctorProfile.verificationStatus,
              appointmentSettings: user.doctorProfile.appointmentSettings,
            }
          : null;

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      profile,
    };
  }

  async updateProfile(userId, role, input, requestId) {
    const existing = await this.repo.findUserWithProfile(userId);
    if (!existing) {
      throw AppError.notFound('User not found');
    }

    if (role === 'RANGER') {
      if (!existing.rangerProfile) {
        throw AppError.notFound('Ranger profile not found');
      }

      const prevPrefs = existing.rangerProfile.notificationPreferences ?? {};
      const prevConsents = existing.rangerProfile.consentFlags ?? {};
      const previousTimezone = existing.rangerProfile.timezone;

      await this.repo.updateRangerProfile(userId, {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.birthYear !== undefined ? { birthYear: input.birthYear } : {}),
        ...(input.notificationPreferences !== undefined
          ? {
              notificationPreferences: {
                ...prevPrefs,
                ...input.notificationPreferences,
              },
            }
          : {}),
        ...(input.consentFlags !== undefined
          ? {
              consentFlags: {
                ...prevConsents,
                ...input.consentFlags,
              },
            }
          : {}),
      });

      const timezoneChanged = input.timezone !== undefined && input.timezone !== previousTimezone;
      if (timezoneChanged && input.timezone) {
        for (const listener of timezoneListeners) {
          await listener({
            rangerId: userId,
            previousTimezone,
            newTimezone: input.timezone,
          });
        }
      }

      await recordAuditLog({
        actorUserId: userId,
        actorRole: role,
        objectType: 'RangerProfile',
        objectId: userId,
        action: timezoneChanged ? 'PROFILE_TIMEZONE_UPDATED' : 'PROFILE_UPDATED',
        metadata: timezoneChanged
          ? { previousTimezone, newTimezone: input.timezone }
          : undefined,
        requestId,
      });

      return this.getMe(userId);
    }

    if (role === 'DOCTOR') {
      if (!existing.doctorProfile) {
        throw AppError.notFound('Doctor profile not found');
      }

      await this.repo.updateDoctorProfile(userId, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.clinicName !== undefined ? { clinicName: input.clinicName } : {}),
        ...(input.clinicCity !== undefined ? { clinicCity: input.clinicCity } : {}),
        ...(input.clinicAddress !== undefined ? { clinicAddress: input.clinicAddress } : {}),
      });

      await recordAuditLog({
        actorUserId: userId,
        actorRole: role,
        objectType: 'DoctorProfile',
        objectId: userId,
        action: 'DOCTOR_PROFILE_UPDATED',
        requestId,
      });

      return this.getMe(userId);
    }

    throw AppError.unprocessable('Profile updates are not supported for this role');
  }
}
