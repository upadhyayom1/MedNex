import { apiClient, getPaged, IS_DEMO_MODE } from './client';
import { assistantService } from './assistantService';
import {
  INITIAL_ADMIN_USERS,
  INITIAL_APPOINTMENTS,
  INITIAL_ASSIGNED_RANGERS,
  INITIAL_AUDIT_LOGS,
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

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
type Availability = { timezone: string | null; slotDurationMinutes: number; slots: { dayOfWeek: number; startTime: string; endTime: string }[] };
export type AppointmentSlot = { startAt: string; endAt: string };
type BackendDoctor = {
  id: string; name: string; specialization: string; clinicName: string; clinicCity: string | null;
};

export const doctorService = {
  async list(): Promise<DoctorProfile[]> {
    if (IS_DEMO_MODE) return INITIAL_DOCTORS;
    return (await getPaged<BackendDoctor>('/doctors')).map((d) => ({
      id: d.id,
      fullName: d.name,
      specialization: d.specialization,
      clinicName: d.clinicName,
      location: d.clinicCity ?? '',
      verified: true,
      bio: '',
      availableSlots: [],
      avatarInitials: d.name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join(''),
    }));
  },

  async getAssignedRangers(): Promise<AssignedRanger[]> {
    if (IS_DEMO_MODE) return INITIAL_ASSIGNED_RANGERS;
    const ids = await getPaged<{ id: string }>('/doctors/me/rangers');
    const summaries = await Promise.all(ids.map(async ({ id }) => {
      const { data } = await apiClient.get<ApiEnvelope<{
        ranger: { id: string; displayName: string };
        grantedScopes: CareGrantScope[];
        sections: {
          summary: { data: { adherence7d: { adherencePct: number | null }; wellnessScore: { overallScore: number | null } } | null };
          symptoms: { data: { recentEntries: { id: string; symptomName: string; symptomCode: string | null; severity: number; startedAt: string; endedAt: string | null }[] } | null };
          medications: { data: { capsules: Pick<import('@/types').PowerCapsule, 'id' | 'name' | 'strength' | 'status'>[] } | null };
          appointments: { data: unknown[] | null };
        };
      }>>(`/doctors/me/rangers/${id}/summary`);
      const { ranger, grantedScopes, sections } = data.data;
      return {
        id: ranger.id,
        rangerId: `RAN-${ranger.id.slice(0, 6).toUpperCase()}`,
        fullName: ranger.displayName,
        scopes: grantedScopes,
        adherenceRate: sections.summary.data?.adherence7d.adherencePct ?? undefined,
        wellnessScore: sections.summary.data?.wellnessScore.overallScore ?? undefined,
        recentSymptoms: sections.symptoms.data?.recentEntries.map((item) => ({
          id: item.id, name: item.symptomName, category: item.symptomCode ?? 'General',
          severity: item.severity, startDate: item.startedAt.slice(0, 10), createdAt: item.startedAt,
          duration: item.endedAt ? 'Resolved' : 'Ongoing',
        })),
        sharedCapsules: sections.medications.data?.capsules,
        appointmentsCount: sections.appointments.data?.length,
      };
    }));
    return summaries;
  },

  async getSlots(id: string, params?: { from: string; to: string; timezone: string }): Promise<AppointmentSlot[]> {
    if (IS_DEMO_MODE) return [];
    const { data } = await apiClient.get<ApiEnvelope<{ slots: AppointmentSlot[] }>>(`/doctors/${id}/availability`, { params });
    return data.data.slots;
  },

  async getAvailability(): Promise<{ timezone: string; slotDurationMinutes: number; labels: string[] }> {
    const { data } = await apiClient.get<ApiEnvelope<Availability>>('/doctors/me/availability');
    const { timezone, slotDurationMinutes, slots } = data.data;
    return { timezone: timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, slotDurationMinutes, labels: slots.map((s) => `${WEEKDAYS[s.dayOfWeek]} ${s.startTime} - ${s.endTime}`) };
  },

  async updateAvailability(labels: string[], timezone: string, slotDurationMinutes: number): Promise<void> {
    if (IS_DEMO_MODE) return;
    const slots = labels.map((label) => {
      const match = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*\s+(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})$/i.exec(label.trim());
      if (!match) throw new Error('Enter an availability window like Mon 09:00 - 12:00');
      return {
        dayOfWeek: WEEKDAYS.findIndex((day) => day.toLowerCase() === match[1].toLowerCase()),
        startTime: match[2],
        endTime: match[3],
      };
    });
    await apiClient.put('/doctors/me/availability', { timezone, slotDurationMinutes, slots });
  },

  async updateProfile(specialization: string): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.patch('/doctors/me', { specialization });
  },
};

type BackendAppointment = {
  id: string; doctorId: string; doctorName: string | null; specialization: string | null;
  clinicName: string | null; rangerId: string; rangerDisplayName: string | null; startAt: string;
  endAt: string; reason: string; status: 'REQUESTED' | 'NO_SHOW' | Exclude<Appointment['status'], 'PENDING'>;
  mode: Appointment['mode']; notes?: { content: string }[];
};

function mapAppointment(a: BackendAppointment): Appointment {
  const mode = a.mode ?? 'TELEHEALTH';
  return {
    id: a.id,
    doctorId: a.doctorId,
    doctorName: a.doctorName ?? 'Clinician',
    specialization: a.specialization ?? 'Consultation',
    rangerId: a.rangerId,
    rangerName: a.rangerDisplayName ?? undefined,
    dateTime: a.startAt,
    endTime: a.endAt,
    location: mode === 'IN_PERSON' ? a.clinicName ?? '' : 'Telehealth',
    mode,
    status: a.status === 'REQUESTED' ? 'PENDING' : a.status === 'NO_SHOW' ? 'CANCELLED' : a.status,
    reason: a.reason,
    notes: a.notes?.at(-1)?.content,
  };
}

export const appointmentService = {
  async list(): Promise<Appointment[]> {
    if (IS_DEMO_MODE) return INITIAL_APPOINTMENTS;
    return (await getPaged<BackendAppointment>('/appointments')).map(mapAppointment);
  },

  async book(payload: Omit<Appointment, 'id' | 'status'>): Promise<Appointment> {
    if (IS_DEMO_MODE) return { ...payload, id: createIdempotencyKey('apt'), status: 'PENDING' };
    const { data } = await apiClient.post<ApiEnvelope<BackendAppointment>>('/appointments', {
      doctorId: payload.doctorId, startAt: payload.dateTime, endAt: payload.endTime,
      reason: payload.reason, mode: payload.mode,
    }, { headers: { 'Idempotency-Key': createIdempotencyKey('apt') } });
    return mapAppointment(data.data);
  },

  async update(id: string, status: Appointment['status'], notes?: string): Promise<Appointment> {
    if (status !== 'PENDING') {
      const action = { CONFIRMED: 'confirm', CANCELLED: 'cancel', COMPLETED: 'complete' }[status];
      const { data } = await apiClient.post<ApiEnvelope<BackendAppointment>>(
        `/appointments/${id}/${action}`, notes && status === 'COMPLETED' ? { note: { content: notes } } : {},
      );
      return mapAppointment(data.data);
    }
    const { data } = await apiClient.get<ApiEnvelope<BackendAppointment>>(`/appointments/${id}`);
    return mapAppointment(data.data);
  },
};

export const hospitalService = {
  async getNearby(lat: number, lon: number, radiusMeters = 10000): Promise<Hospital[]> {
    if (IS_DEMO_MODE) return INITIAL_HOSPITALS;
    const { data } = await apiClient.get<ApiEnvelope<{ items: {
      externalId: string; name: string; address: string | null; distanceMeters: number; phone: string | null;
      emergency: boolean | null; lat: number; lon: number; openingHours: string | null;
    }[] }>>('/hospitals/nearby', { params: { lat, lon, radiusMeters, limit: 15 } });
    return data.data.items.map((h) => ({
      id: h.externalId, name: h.name, address: h.address ?? '', distanceKm: Math.round(h.distanceMeters / 100) / 10,
      phone: h.phone ?? undefined, emergencyAvailable: h.emergency === true, lat: h.lat, lng: h.lon,
      openHours: h.openingHours ?? 'Check facility hours',
    }));
  },
};

export const calendarService = {
  async getConnection() {
    const { data } = await apiClient.get<ApiEnvelope<{ connected: boolean }>>('/calendar/connection');
    return data.data;
  },
  async connect() {
    const { data } = await apiClient.get<ApiEnvelope<{ authorizationUrl: string; state: string }>>('/calendar/connect/google');
    sessionStorage.setItem('mednex.calendarState', data.data.state);
    window.location.assign(data.data.authorizationUrl);
  },
  async completeConnection(code: string, state: string) {
    if (sessionStorage.getItem('mednex.calendarState') !== state) throw new Error('Calendar authorization has expired. Start the connection again.');
    sessionStorage.removeItem('mednex.calendarState');
    await apiClient.get('/calendar/callback/google', { params: { code, state } });
  },
  async sync() {
    await apiClient.post('/calendar/sync', {}, { headers: { 'Idempotency-Key': createIdempotencyKey('calendar') } });
  },
  async disconnect() {
    await apiClient.delete('/calendar/connection');
  },
};

const NOTIFICATION_CATEGORIES: Record<string, AppNotification['category']> = {
  DOSE_UPCOMING: 'UPCOMING_DOSE',
  DOSE_SNOOZED_REMINDER: 'UPCOMING_DOSE',
  DOSE_MISSED: 'MISSED_DOSE',
  DOSE_HIGH_RISK_ALERT: 'HIGH_RISK_PREDICTION',
  APPOINTMENT_BOOKED: 'APPOINTMENT_UPDATE',
  APPOINTMENT_CONFIRMED: 'APPOINTMENT_UPDATE',
  APPOINTMENT_CANCELLED: 'APPOINTMENT_UPDATE',
  APPOINTMENT_RESCHEDULED: 'APPOINTMENT_UPDATE',
  APPOINTMENT_REMINDER: 'APPOINTMENT_REMINDER',
};

export const notificationService = {
  async list(): Promise<AppNotification[]> {
    if (IS_DEMO_MODE) return INITIAL_NOTIFICATIONS;
    const rows = await getPaged<{
      id: string; category: string; title: string; body: string; createdAt: string;
      readAt: string | null; payload?: { occurrenceId?: string };
    }>('/notifications');
    return rows.map((row) => {
      const category = NOTIFICATION_CATEGORIES[row.category] ?? 'HEALTH_INSIGHT';
      return {
        id: row.id, title: row.title, category, message: row.body, timestamp: row.createdAt,
        read: row.readAt !== null, occurrenceId: row.payload?.occurrenceId,
        actionUrl: row.payload?.occurrenceId ? '/doses' : category.startsWith('APPOINTMENT') ? '/appointments' : undefined,
        snoozable: category === 'UPCOMING_DOSE' && Boolean(row.payload?.occurrenceId),
      };
    });
  },
  async markRead(id: string): Promise<void> {
    if (!IS_DEMO_MODE) await apiClient.patch(`/notifications/${id}/read`);
  },
  async markAllRead(): Promise<void> {
    if (!IS_DEMO_MODE) await apiClient.post('/notifications/read-all');
  },
};

export const reminderSettingsService = {
  async get() {
    const { data } = await apiClient.get<ApiEnvelope<{
      leadMinutes: number; quietHoursStart: string | null; quietHoursEnd: string | null;
      channels: Array<'IN_APP' | 'WEB_PUSH'>; revealMedicationNameInPush: boolean;
    }>>('/reminder-settings');
    return data.data;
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
  async list(doctors: DoctorProfile[]): Promise<CareGrant[]> {
    if (IS_DEMO_MODE) return INITIAL_CARE_GRANTS;
    const rows = await getPaged<{
      id: string; doctorId: string; doctorName: string | null; scope: CareGrantScope;
      grantedAt: string; revokedAt: string | null; expiresAt: string | null;
    }>('/care-grants', { activeOnly: false });
    const dates = new Map(rows.map((g) => [g.doctorId, g.grantedAt]));
    const grouped = new Map<string, CareGrant>();
    for (const doctor of doctors) {
      grouped.set(doctor.id, {
        id: doctor.id, doctorId: doctor.id, doctorName: doctor.fullName, specialization: doctor.specialization,
        active: false, scopes: [], grantedAt: dates.get(doctor.id) ?? '',
      });
    }
    for (const row of rows) {
      if (row.revokedAt || (row.expiresAt && Date.parse(row.expiresAt) <= Date.now())) continue;
      const grant = grouped.get(row.doctorId) ?? {
        id: row.doctorId, doctorId: row.doctorId, doctorName: row.doctorName ?? 'Clinician',
        specialization: '', scopes: [], grantedAt: row.grantedAt, active: true,
      };
      grant.active = true;
      grant.scopes.push(row.scope);
      grouped.set(row.doctorId, grant);
    }
    return [...grouped.values()];
  },

  async replace(doctorId: string, scopes: CareGrantScope[]): Promise<void> {
    await apiClient.put(`/care-grants/doctors/${doctorId}`, { scopes });
  },
};

export const adminService = {
  async getUsers(): Promise<AdminUserSummary[]> {
    if (IS_DEMO_MODE) return INITIAL_ADMIN_USERS;
    const rows = await getPaged<Omit<AdminUserSummary, 'fullName'> & {
      displayName?: string | null;
      doctorVerification?: { verificationStatus: string; specialization: string };
    }>('/admin/users');
    return rows.map((u) => ({
      ...u, fullName: u.displayName ?? u.email,
      doctorVerified: u.doctorVerification?.verificationStatus === 'VERIFIED',
      specialization: u.doctorVerification?.specialization,
      status: u.status === 'ACTIVE' && ['UNVERIFIED', 'PENDING'].includes(u.doctorVerification?.verificationStatus ?? '')
        ? 'PENDING_VERIFICATION' : u.status,
    }));
  },
  async verifyDoctor(id: string, decision: 'APPROVED' | 'REJECTED') {
    if (!IS_DEMO_MODE) await apiClient.post(`/admin/doctors/${id}/verify`, { verificationStatus: decision === 'APPROVED' ? 'VERIFIED' : 'REJECTED' });
  },
  async setUserStatus(id: string, status: 'ACTIVE' | 'SUSPENDED') {
    if (!IS_DEMO_MODE) await apiClient.patch(`/admin/users/${id}/status`, { status });
  },
  async getJobsHealth(): Promise<SystemJobHealth[]> {
    if (IS_DEMO_MODE) return INITIAL_JOBS;
    const { data } = await apiClient.get<ApiEnvelope<{
      timestamp: string; queues: Record<string, { completed: number; failed: number }> | null;
    }>>('/admin/jobs/health');
    return Object.entries(data.data.queues ?? {}).map(([name, counts]) => ({
      name, queue: name, status: counts.failed ? 'DEGRADED' : 'HEALTHY',
      lastRunAt: '', processedCount: counts.completed, failedCount: counts.failed,
    }));
  },
  async getAuditLogs(): Promise<AuditLogEntry[]> {
    if (IS_DEMO_MODE) return INITIAL_AUDIT_LOGS;
    const rows = await getPaged<{
      id: string; actorRole: AuditLogEntry['actorRole']; action: string; objectType: string; recordedAt: string;
    }>('/admin/audit');
    return rows.map((r) => ({
      id: r.id, actorRole: r.actorRole, action: r.action, targetType: r.objectType, timestamp: r.recordedAt,
      status: r.action.includes('DENIED') ? 'DENIED' : 'SUCCESS',
    }));
  },
};

export const profileExport = {
  async download() {
    const [profile, capsules, archivedCapsules, doses, symptoms, appointments, grants, notifications, conversations] = await Promise.all([
      apiClient.get<ApiEnvelope<unknown>>('/users/me').then(({ data }) => data.data),
      getPaged<unknown>('/capsules'),
      getPaged<unknown>('/capsules', { status: 'ARCHIVED' }),
      getPaged<unknown>('/doses', { from: '1900-01-01T00:00:00.000Z', to: '9999-12-31T23:59:59.999Z' }),
      getPaged<unknown>('/symptoms'),
      getPaged<unknown>('/appointments'),
      getPaged<unknown>('/care-grants', { activeOnly: false }),
      getPaged<unknown>('/notifications'),
      assistantService.listConversations(),
    ]);
    return { profile, capsules: [...capsules, ...archivedCapsules], doses, symptoms, appointments, grants, notifications, conversations };
  },
};
