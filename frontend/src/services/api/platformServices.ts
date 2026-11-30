import { apiClient, IS_DEMO_MODE } from './client';
import {
  INITIAL_ADMIN_USERS,
  INITIAL_APPOINTMENTS,
  INITIAL_ASSIGNED_RANGERS,
  INITIAL_AUDIT_LOGS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CARE_GRANTS,
  INITIAL_DOCTORS,
  INITIAL_HOSPITALS,
  INITIAL_JOBS,
  INITIAL_NOTIFICATIONS,
} from '@/store/demoStore';
import {
  AdminUserSummary,
  ApiEnvelope,
  Appointment,
  AppNotification,
  AssignedRanger,
  AuditLogEntry,
  CalendarEvent,
  CareGrant,
  DoctorProfile,
  Hospital,
  SystemJobHealth,
} from '@/types';
import { createIdempotencyKey } from '@/utils/date';

export const healthService = {
  async checkLive(): Promise<boolean> {
    try {
      const res = await apiClient.get<ApiEnvelope<{ status: string }>>('/health/live', {
        timeout: 2500,
      });
      return res.data?.data?.status === 'ok';
    } catch {
      return false;
    }
  },
};

export const doctorService = {
  async list(): Promise<DoctorProfile[]> {
    if (IS_DEMO_MODE) return [...INITIAL_DOCTORS];
    const res = await apiClient.get<ApiEnvelope<DoctorProfile[]>>('/doctors');
    return res.data.data;
  },
  async getAssignedRangers(): Promise<AssignedRanger[]> {
    if (IS_DEMO_MODE) return [...INITIAL_ASSIGNED_RANGERS];
    const res = await apiClient.get<ApiEnvelope<AssignedRanger[]>>('/doctors/me/rangers');
    return res.data.data;
  },
  async updateAvailability(slots: unknown[]): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.put('/doctors/me/availability', { slots });
  },
};

export const appointmentService = {
  async list(): Promise<Appointment[]> {
    if (IS_DEMO_MODE) return [...INITIAL_APPOINTMENTS];
    const res = await apiClient.get<ApiEnvelope<Appointment[]>>('/appointments');
    return res.data.data;
  },
  async book(payload: Omit<Appointment, 'id' | 'status'>): Promise<Appointment> {
    if (IS_DEMO_MODE) {
      return { ...payload, id: `apt-${Date.now()}`, status: 'PENDING' };
    }
    const res = await apiClient.post<ApiEnvelope<Appointment>>('/appointments', payload, {
      headers: { 'Idempotency-Key': createIdempotencyKey('apt') },
    });
    return res.data.data;
  },
  async confirm(id: string): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.post(`/appointments/${id}/confirm`);
  },
  async cancel(id: string, reason = 'Cancelled by user'): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.post(`/appointments/${id}/cancel`, { reason });
  },
};

export const hospitalService = {
  async getNearby(lat = 28.6139, lng = 77.209, radiusMeters = 10000): Promise<Hospital[]> {
    if (IS_DEMO_MODE) return [...INITIAL_HOSPITALS];
    const res = await apiClient.get<ApiEnvelope<Hospital[]>>('/hospitals/nearby', {
      params: { lat, lng, radiusMeters },
    });
    return res.data.data;
  },
};

export const calendarService = {
  async getEvents(): Promise<CalendarEvent[]> {
    if (IS_DEMO_MODE) return [...INITIAL_CALENDAR_EVENTS];
    const res = await apiClient.get<ApiEnvelope<CalendarEvent[]>>('/calendar/events');
    return res.data.data;
  },
};

export const notificationService = {
  async list(): Promise<AppNotification[]> {
    if (IS_DEMO_MODE) return [...INITIAL_NOTIFICATIONS];
    const res = await apiClient.get<ApiEnvelope<AppNotification[]>>('/notifications');
    return res.data.data;
  },
  async markRead(id: string): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.post(`/notifications/${id}/read`);
  },
  async markAllRead(): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.post('/notifications/read-all');
  },
};

export const careGrantService = {
  async list(): Promise<CareGrant[]> {
    if (IS_DEMO_MODE) return [...INITIAL_CARE_GRANTS];
    const res = await apiClient.get<ApiEnvelope<CareGrant[]>>('/care-grants');
    return res.data.data;
  },
};

export const adminService = {
  async getUsers(): Promise<AdminUserSummary[]> {
    if (IS_DEMO_MODE) return [...INITIAL_ADMIN_USERS];
    const res = await apiClient.get<ApiEnvelope<AdminUserSummary[]>>('/admin/users');
    return res.data.data;
  },
  async verifyDoctor(id: string, decision: 'APPROVED' | 'REJECTED' = 'APPROVED'): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.post(`/admin/doctors/${id}/verify`, { decision });
  },
  async setUserStatus(id: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.patch(`/admin/users/${id}/status`, { status });
  },
  async getJobsHealth(): Promise<SystemJobHealth[]> {
    if (IS_DEMO_MODE) return [...INITIAL_JOBS];
    const res = await apiClient.get<ApiEnvelope<SystemJobHealth[]>>('/admin/jobs/health');
    return res.data.data;
  },
  async getAuditLogs(): Promise<AuditLogEntry[]> {
    if (IS_DEMO_MODE) return [...INITIAL_AUDIT_LOGS];
    const res = await apiClient.get<ApiEnvelope<AuditLogEntry[]>>('/admin/audit');
    return res.data.data;
  },
};
