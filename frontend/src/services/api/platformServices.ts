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
  CareGrantScope,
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
    try {
      const res = await apiClient.get<ApiEnvelope<Array<Record<string, unknown>>>>('/doctors');
      return res.data.data.map((d) => ({
        id: String(d.id),
        fullName: String(d.name || d.fullName || 'Clinician'),
        specialization: String(d.specialization || 'General Practice'),
        clinicName: String(d.clinicName || 'Medical Center'),
        location: String(d.clinicCity || d.location || ''),
        verified: d.verificationStatus === 'VERIFIED' || Boolean(d.verified),
        bio: String(d.bio || 'Board-certified clinician available via Ranger Med-Core.'),
        experienceYears: Number(d.experienceYears || 8),
        rating: Number(d.rating || 4.8),
        availableSlots: Array.isArray(d.availableSlots)
          ? (d.availableSlots as string[])
          : ['Tomorrow 10:00 AM', 'Thu 02:00 PM'],
        avatarInitials: String(d.name || d.fullName || 'DR')
          .split(' ')
          .map((p) => p[0])
          .slice(0, 2)
          .join(''),
      }));
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_DOCTORS];
      throw err;
    }
  },

  async getAssignedRangers(): Promise<AssignedRanger[]> {
    if (IS_DEMO_MODE) return [...INITIAL_ASSIGNED_RANGERS];
    return [];
  },

  async getSharedRangerSummary(rangerId: string): Promise<Record<string, unknown> | null> {
    try {
      const res = await apiClient.get<ApiEnvelope<Record<string, unknown>>>(
        `/doctors/me/rangers/${rangerId}/summary`
      );
      return res.data.data;
    } catch {
      return null;
    }
  },

  async updateAvailability(weeklySlots: unknown[]): Promise<void> {
    try {
      await apiClient.put('/doctors/me/availability', { slots: weeklySlots });
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
};

export const appointmentService = {
  async list(): Promise<Appointment[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<Array<Record<string, unknown>>>>('/appointments');
      return res.data.data.map((a) => ({
        id: String(a.id),
        doctorId: String(a.doctorId),
        doctorName: String(a.doctorName || 'Assigned Clinician'),
        specialization: String(a.specialization || 'Clinical Consultation'),
        rangerId: a.rangerId ? String(a.rangerId) : undefined,
        rangerName: a.rangerName ? String(a.rangerName) : undefined,
        dateTime: String(a.startAt || a.dateTime),
        location: String(a.location || 'Telehealth / Clinic'),
        mode: (a.mode as 'IN_PERSON' | 'TELEHEALTH') || 'TELEHEALTH',
        status: a.status === 'REQUESTED' ? 'PENDING' : (a.status as Appointment['status']),
        reason: String(a.reason || ''),
      }));
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_APPOINTMENTS];
      throw err;
    }
  },

  async book(payload: Omit<Appointment, 'id' | 'status'>): Promise<Appointment> {
    try {
      const start = new Date(payload.dateTime);
      const end = new Date(start.getTime() + 30 * 60_000);
      const res = await apiClient.post<ApiEnvelope<{ id: string; status: string }>>(
        '/appointments',
        {
          doctorId: payload.doctorId,
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          reason: payload.reason,
        },
        { headers: { 'Idempotency-Key': createIdempotencyKey('apt') } }
      );
      return {
        ...payload,
        id: res.data.data.id,
        status: res.data.data.status === 'REQUESTED' ? 'PENDING' : 'CONFIRMED',
      };
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
    return { ...payload, id: `apt-${Date.now()}`, status: 'PENDING' };
  },

  async confirm(id: string): Promise<void> {
    try {
      await apiClient.post(`/appointments/${id}/confirm`);
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },

  async cancel(id: string, reason = 'Cancelled by participant'): Promise<void> {
    try {
      await apiClient.post(`/appointments/${id}/cancel`, { reason });
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },

  async addNote(id: string, content: string): Promise<void> {
    try {
      await apiClient.post(`/appointments/${id}/notes`, { content });
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
};

export const hospitalService = {
  async getNearby(lat = 28.6139, lon = 77.209, radiusMeters = 10000): Promise<Hospital[]> {
    try {
      const res = await apiClient.get<
        ApiEnvelope<{ items?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>>
      >('/hospitals/nearby', { params: { lat, lon, radiusMeters, limit: 15 } });
      const data = res.data.data;
      const items = Array.isArray(data) ? data : data.items || [];
      if (items.length > 0) {
        return items.map((h, i) => ({
          id: String(h.id || `hosp-osm-${i}`),
          name: String(h.name || 'Medical Facility'),
          address: String(h.address || 'OpenStreetMap Listed Facility'),
          distanceKm: Number(((Number(h.distanceMeters || 1800)) / 1000).toFixed(1)),
          phone: h.phone ? String(h.phone) : undefined,
          emergencyAvailable: Boolean(h.emergency ?? true),
          lat: Number(h.lat ?? lat),
          lng: Number(h.lon ?? h.lng ?? lon),
          openHours: String(h.openingHours || 'Check facility hours'),
        }));
      }
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
    return [...INITIAL_HOSPITALS];
  },
};

export const calendarService = {
  async getEvents(): Promise<CalendarEvent[]> {
    return [...INITIAL_CALENDAR_EVENTS];
  },
  async getConnection() {
    try {
      const res = await apiClient.get<ApiEnvelope<{ connected: boolean; provider?: string }>>(
        '/calendar/connection'
      );
      return res.data.data;
    } catch {
      return { connected: false };
    }
  },
  async syncNow() {
    try {
      await apiClient.post('/calendar/sync');
    } catch {
      // ignore in demo
    }
  },
};

export const notificationService = {
  async list(): Promise<AppNotification[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<AppNotification[]>>('/notifications');
      return res.data.data;
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_NOTIFICATIONS];
      throw err;
    }
  },
  async markRead(id: string): Promise<void> {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
  async markAllRead(): Promise<void> {
    try {
      await apiClient.post('/notifications/read-all');
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
};

export const reminderSettingsService = {
  async get() {
    try {
      const res = await apiClient.get<ApiEnvelope<Record<string, unknown>>>('/reminder-settings');
      return res.data.data;
    } catch {
      return null;
    }
  },
  async update(payload: {
    leadMinutes: number;
    quietHoursStart: string | null;
    quietHoursEnd: string | null;
    channels: Array<'IN_APP' | 'WEB_PUSH'>;
    revealMedicationNameInPush: boolean;
  }) {
    try {
      await apiClient.put('/reminder-settings', payload);
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
};

export const careGrantService = {
  async list(): Promise<CareGrant[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<Array<Record<string, unknown>>>>('/care-grants');
      const grouped = new Map<string, CareGrant>();
      for (const item of res.data.data) {
        const docId = String(item.doctorId);
        const existing = grouped.get(docId);
        const scope = item.scope as CareGrantScope;
        const active = !item.revokedAt;
        if (existing) {
          if (active && !existing.scopes.includes(scope)) existing.scopes.push(scope);
        } else {
          grouped.set(docId, {
            id: String(item.id),
            doctorId: docId,
            doctorName: String(item.doctorName || 'Doctor'),
            specialization: 'Authorized Clinician',
            scopes: active ? [scope] : [],
            grantedAt: String(item.grantedAt),
            active,
          });
        }
      }
      return Array.from(grouped.values());
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_CARE_GRANTS];
      throw err;
    }
  },

  async grant(doctorId: string, scopes: CareGrantScope[]): Promise<void> {
    try {
      await apiClient.post('/care-grants', { doctorId, scopes });
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },

  async revoke(grantId: string): Promise<void> {
    try {
      await apiClient.delete(`/care-grants/${grantId}`);
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
};

export const adminService = {
  async getUsers(): Promise<AdminUserSummary[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<AdminUserSummary[]>>('/admin/users');
      return res.data.data;
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_ADMIN_USERS];
      throw err;
    }
  },
  async verifyDoctor(id: string, decision: 'APPROVED' | 'REJECTED' = 'APPROVED'): Promise<void> {
    try {
      await apiClient.post(`/admin/doctors/${id}/verify`, { decision });
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
  async setUserStatus(id: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void> {
    try {
      await apiClient.patch(`/admin/users/${id}/status`, { status });
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
  async getJobsHealth(): Promise<SystemJobHealth[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<SystemJobHealth[]>>('/admin/jobs/health');
      return res.data.data;
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_JOBS];
      throw err;
    }
  },
  async getAuditLogs(): Promise<AuditLogEntry[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<AuditLogEntry[]>>('/admin/audit');
      return res.data.data;
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_AUDIT_LOGS];
      throw err;
    }
  },
};
