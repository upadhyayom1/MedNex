import { apiClient, IS_DEMO_MODE, setAuthTokens, refreshSession } from './client';
import { DEMO_USERS } from '@/store/demoStore';
import { ApiEnvelope, User, UserRole } from '@/types';

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
  roleOverride?: UserRole;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  timezone: string;
  birthYear?: number;
  notificationPreferences: {
    email: boolean;
    push: boolean;
  };
}

export interface RegisterDoctorPayload {
  fullName: string;
  email: string;
  password: string;
  specialization: string;
  licenseNumber: string;
  clinicName: string;
  city?: string;
}

interface BackendAuthResponse {
  user: {
    id: string;
    email: string;
    role: UserRole;
    status: string;
    profile?: Record<string, unknown> | null;
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
    tokenType: 'Bearer';
    expiresInSeconds: number;
  };
  sessionId: string;
}

function mapBackendUser(raw: BackendAuthResponse['user'], fallbackName?: string): User {
  const profile = raw.profile || {};
  const displayName =
    (profile.displayName as string) ||
    (profile.name as string) ||
    fallbackName ||
    raw.email.split('@')[0];

  const prefs = (profile.notificationPreferences as Record<string, unknown>) || {};
  return {
    id: raw.id,
    rangerId: `${raw.role.slice(0, 3)}-${raw.id.slice(0, 6).toUpperCase()}`,
    fullName: displayName,
    email: raw.email,
    role: raw.role,
    timezone: (profile.timezone as string) || 'UTC',
    healthStatus: 'OPTIMAL',
    aiConsent: Boolean((profile.consentFlags as Record<string, unknown>)?.assistantContextEnabled ?? true),
    doctorVerified: (profile.verificationStatus as string) === 'VERIFIED',
    specialization: (profile.specialization as string) || undefined,
    notificationPreferences: {
      email: Boolean(prefs.email ?? true),
      push: Array.isArray(prefs.channels) ? prefs.channels.includes('WEB_PUSH') : true,
      sms: false,
      quietHoursStart: (prefs.quietHoursStart as string) || '23:00',
      quietHoursEnd: (prefs.quietHoursEnd as string) || '06:30',
      leadTimeMinutes: Number(prefs.leadMinutes ?? 15),
    },
  };
}

export const authService = {
  async login(payload: LoginPayload): Promise<{ user: User; accessToken: string; isDemo: boolean }> {
    try {
      if (!IS_DEMO_MODE || !payload.roleOverride) {
        const res = await apiClient.post<ApiEnvelope<BackendAuthResponse>>('/auth/login', {
          email: payload.email,
          password: payload.password,
          deviceName: 'Ranger Med-Core Web',
        });
        const { user, tokens, sessionId } = res.data.data;
        setAuthTokens(tokens.accessToken, tokens.refreshToken, { sessionId, remember: payload.rememberMe ?? false });
        const me = await authService.getMe().catch(() => mapBackendUser(user));
        return {
          user: me || mapBackendUser(user),
          accessToken: tokens.accessToken,
          isDemo: false,
        };
      }
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }

    const role: UserRole =
      payload.roleOverride ||
      (payload.email.includes('doc') || payload.email.includes('billy')
        ? 'DOCTOR'
        : payload.email.includes('admin') || payload.email.includes('ops')
        ? 'HEALTH_ADMIN'
        : 'RANGER');
    const user = { ...DEMO_USERS[role] };
    const token = `demo-token-${role.toLowerCase()}`;
    setAuthTokens(token, null);
    return { user, accessToken: token, isDemo: true };
  },

  async register(payload: RegisterPayload): Promise<{ user: User; accessToken: string; isDemo: boolean }> {
    try {
      const res = await apiClient.post<ApiEnvelope<BackendAuthResponse>>('/auth/register', {
        email: payload.email,
        password: payload.password,
        displayName: payload.fullName,
        timezone: payload.timezone,
        birthYear: payload.birthYear,
        notificationPreferences: { email: payload.notificationPreferences.email, channels: payload.notificationPreferences.push ? ['IN_APP', 'WEB_PUSH'] : ['IN_APP'] },
        deviceName: 'Ranger Med-Core Web',
      });
      const { user, tokens, sessionId } = res.data.data;
      setAuthTokens(tokens.accessToken, tokens.refreshToken, { sessionId, remember: false });
      return {
        user: await authService.getMe().catch(() => mapBackendUser({
          ...user,
          profile: {
            displayName: payload.fullName, timezone: payload.timezone,
            notificationPreferences: { email: payload.notificationPreferences.email, channels: payload.notificationPreferences.push ? ['WEB_PUSH'] : ['IN_APP'] },
          },
        })),
        accessToken: tokens.accessToken,
        isDemo: false,
      };
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }

    const user: User = {
      ...DEMO_USERS.RANGER,
      id: `usr-${Date.now()}`,
      rangerId: `RGR-${Math.floor(10 + Math.random() * 89)}-NEW`,
      fullName: payload.fullName,
      email: payload.email,
      timezone: payload.timezone,
      notificationPreferences: {
        ...DEMO_USERS.RANGER.notificationPreferences,
        email: payload.notificationPreferences.email,
        push: payload.notificationPreferences.push,
      },
    };
    const token = 'demo-token-ranger';
    setAuthTokens(token, null);
    return { user, accessToken: token, isDemo: true };
  },

  async registerDoctor(payload: RegisterDoctorPayload): Promise<{ user: User; accessToken: string; isDemo: boolean }> {
    try {
      const res = await apiClient.post<ApiEnvelope<BackendAuthResponse>>('/auth/register-doctor', {
        email: payload.email,
        password: payload.password,
        name: payload.fullName,
        specialization: payload.specialization,
        licenseId: payload.licenseNumber,
        clinicName: payload.clinicName,
        clinicCity: payload.city,
        deviceName: 'Ranger Med-Core Web',
      });
      const { user, tokens, sessionId } = res.data.data;
      setAuthTokens(tokens.accessToken, tokens.refreshToken, { sessionId, remember: false });
      return {
        user: await authService.getMe().catch(() => mapBackendUser({
          ...user, profile: { name: payload.fullName, specialization: payload.specialization, verificationStatus: 'UNVERIFIED' },
        })),
        accessToken: tokens.accessToken,
        isDemo: false,
      };
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }

    const user: User = {
      ...DEMO_USERS.DOCTOR,
      id: `usr-doc-${Date.now()}`,
      rangerId: `DOC-${Math.floor(100 + Math.random() * 899)}`,
      fullName: payload.fullName,
      email: payload.email,
      doctorVerified: false,
      specialization: payload.specialization,
    };
    const token = 'demo-token-doctor';
    setAuthTokens(token, null);
    return { user, accessToken: token, isDemo: true };
  },

  async restoreSession(): Promise<User> {
    await refreshSession();
    return authService.getMe();
  },

  async getMe(): Promise<User> {
    const res = await apiClient.get<ApiEnvelope<BackendAuthResponse['user']>>('/users/me');
    return mapBackendUser(res.data.data);
  },

  async updateMe(patch: Record<string, unknown>): Promise<User | null> {
    const res = await apiClient.patch<ApiEnvelope<BackendAuthResponse['user']>>('/users/me', patch);
    return mapBackendUser(res.data.data);
  },

  async listSessions(): Promise<Array<{ id: string; deviceName: string | null; isCurrent: boolean; lastUsedAt: string }>> {
    try {
      const res = await apiClient.get<ApiEnvelope<Array<{ id: string; deviceName: string | null; isCurrent: boolean; lastUsedAt: string }>>>('/users/me/sessions');
      return res.data.data;
    } catch {
      return [];
    }
  },

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    if (IS_DEMO_MODE) {
      return { message: `If an account is registered for ${email}, password recovery steps have been prepared.` };
    }
    const res = await apiClient.post<ApiEnvelope<{ message: string }>>('/auth/forgot-password', {
      email,
    });
    return res.data.data;
  },

  async resetPassword(token: string, password: string): Promise<void> {
    await apiClient.post('/auth/reset-password', { token, password });
    setAuthTokens(null, null);
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // ignore if demo session
    } finally {
      setAuthTokens(null, null);
    }
  },
};
