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

export const authService = {
  async login(payload: LoginPayload): Promise<{ user: User; accessToken: string }> {
    if (IS_DEMO_MODE) {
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
    }
    const res = await apiClient.post<ApiEnvelope<{ user: User; accessToken: string }>>(
      '/auth/login',
      payload
    );
    setAccessToken(res.data.data.accessToken);
    return res.data.data;
  },

  async register(payload: RegisterPayload): Promise<{ user: User; accessToken: string }> {
    if (IS_DEMO_MODE) {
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
    }
    const res = await apiClient.post<ApiEnvelope<{ user: User; accessToken: string }>>(
      '/auth/register',
      payload
    );
    setAccessToken(res.data.data.accessToken);
    return res.data.data;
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
