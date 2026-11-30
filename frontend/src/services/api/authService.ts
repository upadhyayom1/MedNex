import { apiClient, IS_DEMO_MODE, setAccessToken } from './client';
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
  city: string;
}

export const authService = {
  async login(payload: LoginPayload): Promise<{ user: User; accessToken: string }> {
    if (!IS_DEMO_MODE) {
      const res = await apiClient.post<ApiEnvelope<{ user: User; accessToken: string }>>(
        '/auth/login',
        { email: payload.email, password: payload.password }
      );
      setAccessToken(res.data.data.accessToken);
      return res.data.data;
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
    setAccessToken(token);
    return { user, accessToken: token };
  },

  async register(payload: RegisterPayload): Promise<{ user: User; accessToken: string }> {
    if (!IS_DEMO_MODE) {
      const res = await apiClient.post<ApiEnvelope<{ user: User; accessToken: string }>>(
        '/auth/register',
        payload
      );
      setAccessToken(res.data.data.accessToken);
      return res.data.data;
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
    setAccessToken(token);
    return { user, accessToken: token };
  },

  async registerDoctor(payload: RegisterDoctorPayload): Promise<{ user: User; accessToken: string }> {
    if (!IS_DEMO_MODE) {
      const res = await apiClient.post<ApiEnvelope<{ user: User; accessToken: string }>>(
        '/auth/register-doctor',
        payload
      );
      setAccessToken(res.data.data.accessToken);
      return res.data.data;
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
    setAccessToken(token);
    return { user, accessToken: token };
  },

  async getMe(): Promise<User | null> {
    if (IS_DEMO_MODE) return null;
    try {
      const res = await apiClient.get<ApiEnvelope<User>>('/users/me');
      return res.data.data;
    } catch {
      return null;
    }
  },

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    if (IS_DEMO_MODE) {
      return { message: `Reset instructions dispatched to ${email} if an account exists.` };
    }
    const res = await apiClient.post<ApiEnvelope<{ message: string }>>('/auth/forgot-password', {
      email,
    });
    return res.data.data;
  },

  async logout(): Promise<void> {
    setAccessToken(null);
    if (!IS_DEMO_MODE) {
      await apiClient.post('/auth/logout').catch(() => undefined);
    }
  },
};
