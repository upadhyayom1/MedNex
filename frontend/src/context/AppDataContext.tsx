import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  AdminUserSummary,
  Appointment,
  AppNotification,
  AssignedRanger,
  AssistantConversation,
  AuditLogEntry,
  CalendarEvent,
  CareGrant,
  CareGrantScope,
  DoctorProfile,
  DoseOccurrence,
  DoseStatus,
  Hospital,
  MissedDosePrediction,
  PowerCapsule,
  SymptomRecord,
  SystemJobHealth,
  TimelineEvent,
} from '@/types';
import {
  INITIAL_ADMIN_USERS,
  INITIAL_APPOINTMENTS,
  INITIAL_ASSIGNED_RANGERS,
  INITIAL_AUDIT_LOGS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CAPSULES,
  INITIAL_CARE_GRANTS,
  INITIAL_CONVERSATIONS,
  INITIAL_DOCTORS,
  INITIAL_DOSES,
  INITIAL_HOSPITALS,
  INITIAL_JOBS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PREDICTIONS,
  INITIAL_SYMPTOMS,
  INITIAL_TIMELINE,
} from '@/store/demoStore';
import {
  adminService,
  appointmentService,
  assistantService,
  capsuleService,
  CheckSymptomPayload,
  doseService,
  healthService,
  notificationService,
  symptomService,
} from '@/services/api';
import { toast } from 'sonner';

interface AppDataContextValue {
  apiConnected: boolean;
  capsules: PowerCapsule[];
  doses: DoseOccurrence[];
  predictions: MissedDosePrediction[];
  symptoms: SymptomRecord[];
  timeline: TimelineEvent[];
  doctors: DoctorProfile[];
  appointments: Appointment[];
  hospitals: Hospital[];
  notifications: AppNotification[];
  calendarEvents: CalendarEvent[];
  conversations: AssistantConversation[];
  careGrants: CareGrant[];
  assignedRangers: AssignedRanger[];
  adminUsers: AdminUserSummary[];
  systemJobs: SystemJobHealth[];
  auditLogs: AuditLogEntry[];
  googleCalendarConnected: boolean;
  setGoogleCalendarConnected: (val: boolean) => void;
  updateDoseStatus: (doseId: string, action: 'take' | 'skip' | 'snooze' | 'correct', statusOverride?: DoseStatus) => Promise<void>;
  addCapsule: (payload: Partial<PowerCapsule>) => Promise<PowerCapsule>;
  updateCapsuleStatus: (id: string, action: 'pause' | 'resume' | 'archive') => Promise<void>;
  logAndAssessSymptom: (payload: CheckSymptomPayload) => Promise<SymptomRecord>;
  sendAssistantMessage: (conversationId: string, content: string) => Promise<void>;
  createConversation: () => string;
  bookAppointment: (payload: Omit<Appointment, 'id' | 'status'>) => void;
  updateAppointmentStatus: (id: string, status: Appointment['status'], notes?: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  snoozeNotification: (id: string) => void;
  toggleCareGrant: (grantId: string) => void;
  updateCareGrantScopes: (grantId: string, scopes: CareGrantScope[]) => void;
  verifyDoctor: (userId: string) => void;
  toggleUserStatus: (userId: string) => void;
}

const AppDataContext = createContext<AppDataContextValue | undefined>(undefined);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [apiConnected, setApiConnected] = useState(false);
  const [capsules, setCapsules] = useState<PowerCapsule[]>(INITIAL_CAPSULES);
  const [doses, setDoses] = useState<DoseOccurrence[]>(INITIAL_DOSES);
  const [predictions] = useState<MissedDosePrediction[]>(INITIAL_PREDICTIONS);
  const [symptoms, setSymptoms] = useState<SymptomRecord[]>(INITIAL_SYMPTOMS);
  const [timeline, setTimeline] = useState<TimelineEvent[]>(INITIAL_TIMELINE);
  const [doctors] = useState<DoctorProfile[]>(INITIAL_DOCTORS);
  const [appointments, setAppointments] = useState<Appointment[]>(INITIAL_APPOINTMENTS);
  const [hospitals] = useState<Hospital[]>(INITIAL_HOSPITALS);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(INITIAL_CALENDAR_EVENTS);
  const [conversations, setConversations] = useState<AssistantConversation[]>(INITIAL_CONVERSATIONS);
  const [careGrants, setCareGrants] = useState<CareGrant[]>(INITIAL_CARE_GRANTS);
  const [assignedRangers] = useState<AssignedRanger[]>(INITIAL_ASSIGNED_RANGERS);
  const [adminUsers, setAdminUsers] = useState<AdminUserSummary[]>(INITIAL_ADMIN_USERS);
  const [systemJobs] = useState<SystemJobHealth[]>(INITIAL_JOBS);
  const [auditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const [googleCalendarConnected, setGoogleCalendarConnected] = useState(true);

  useEffect(() => {
    healthService.checkLive().then((ok) => setApiConnected(ok));
  }, []);

  const updateDoseStatus = async (
    doseId: string,
    action: 'take' | 'skip' | 'snooze' | 'correct',
    statusOverride?: DoseStatus
  ) => {
    const target = doses.find((d) => d.id === doseId);
    if (!target) return;

    const res = await doseService.updateStatus(doseId, action, { status: statusOverride });
    setDoses((prev) =>
      prev.map((d) =>
        d.id === doseId
          ? {
              ...d,
              status: res.status,
              takenAt: res.takenAt || d.takenAt,
              snoozedUntil:
                action === 'snooze' ? new Date(Date.now() + 15 * 60_000).toISOString() : d.snoozedUntil,
            }
          : d
      )
    );

    const eventType =
      res.status === 'TAKEN'
        ? 'DOSE_TAKEN'
        : res.status === 'SKIPPED'
        ? 'DOSE_SKIPPED'
        : 'REMINDER_ALERT';

    setTimeline((prev) => [
      {
        id: `tl-${Date.now()}`,
        type: eventType,
        title: `${target.capsuleName} ${res.status.toLowerCase()}`,
        description: `${target.dosage} (${target.strength}) updated to ${res.status}.`,
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);

    toast.success(`${target.capsuleName} marked as ${res.status.toLowerCase()}`);
  };

  const addCapsule = async (payload: Partial<PowerCapsule>) => {
    const created = await capsuleService.create(payload);
    setCapsules((prev) => [created, ...prev]);
    toast.success(`Power Capsule "${created.name}" activated`);
    return created;
  };

  const updateCapsuleStatus = async (id: string, action: 'pause' | 'resume' | 'archive') => {
    await capsuleService.updateStatus(id, action);
    const nextStatus = action === 'pause' ? 'PAUSED' : action === 'resume' ? 'ACTIVE' : 'ARCHIVED';
    setCapsules((prev) => prev.map((c) => (c.id === id ? { ...c, status: nextStatus } : c)));
    toast.success(`Capsule status updated to ${nextStatus.toLowerCase()}`);
  };

  const logAndAssessSymptom = async (payload: CheckSymptomPayload) => {
    const record = await symptomService.check(payload);
    setSymptoms((prev) => [record, ...prev]);
    setTimeline((prev) => [
      {
        id: `tl-${Date.now()}`,
        type: 'SYMPTOM_ASSESSED',
        title: `Symptom Logged: ${record.name}`,
        description: `Severity ${record.severity}/10 • Urgency: ${record.assessment?.urgency || 'UNCERTAIN'}`,
        timestamp: record.createdAt,
      },
      ...prev,
    ]);
    if (record.assessment?.urgency === 'EMERGENCY') {
      toast.error('Emergency warning detected! Please review red-flag guidance immediately.');
    } else {
      toast.success('Symptom logged and advisory assessment generated.');
    }
    return record;
  };

  const sendAssistantMessage = async (conversationId: string, content: string) => {
    const userMsg = {
      id: `msg-u-${Date.now()}`,
      role: 'user' as const,
      content,
      timestamp: new Date().toISOString(),
    };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              updatedAt: new Date().toISOString(),
              title: c.messages.length <= 1 ? content.slice(0, 34) : c.title,
              messages: [...c.messages, userMsg],
            }
          : c
      )
    );

    const reply = await assistantService.sendMessage(conversationId, content);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? { ...c, updatedAt: new Date().toISOString(), messages: [...c.messages, reply] }
          : c
      )
    );
  };

  const createConversation = () => {
    const id = `conv-${Date.now()}`;
    const newConv: AssistantConversation = {
      id,
      title: 'New Med-Core Consultation',
      updatedAt: new Date().toISOString(),
      messages: [
        {
          id: `msg-init-${Date.now()}`,
          role: 'assistant',
          content:
            'New secure channel established. Ask me about your Power Capsule schedule, adherence trends, or self-reported symptoms.',
          timestamp: new Date().toISOString(),
          safetyNotice: 'Advisory only — never replaces clinician guidance.',
        },
      ],
    };
    setConversations((prev) => [newConv, ...prev]);
    return id;
  };

  const bookAppointment = (payload: Omit<Appointment, 'id' | 'status'>) => {
    void appointmentService.book(payload).catch(() => undefined);
    const newApt: Appointment = {
      ...payload,
      id: `apt-${Date.now()}`,
      status: 'PENDING',
    };
    setAppointments((prev) => [newApt, ...prev]);
    setCalendarEvents((prev) => [
      {
        id: `cal-${Date.now()}`,
        title: `${payload.doctorName} — Consultation`,
        type: 'APPOINTMENT',
        start: payload.dateTime,
        status: 'PENDING',
        editable: true,
        details: payload.reason,
      },
      ...prev,
    ]);
    setTimeline((prev) => [
      {
        id: `tl-${Date.now()}`,
        type: 'APPOINTMENT',
        title: `Appointment Requested: ${payload.doctorName}`,
        description: payload.reason,
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
    toast.success(`Appointment requested with ${payload.doctorName}`);
  };

  const updateAppointmentStatus = (id: string, status: Appointment['status'], notes?: string) => {
    if (status === 'CONFIRMED') void appointmentService.confirm(id).catch(() => undefined);
    if (status === 'CANCELLED') void appointmentService.cancel(id).catch(() => undefined);
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status, notes: notes ?? a.notes } : a))
    );
    toast.success(`Appointment ${status.toLowerCase()}`);
  };

  const markNotificationRead = (id: string) => {
    void notificationService.markRead(id).catch(() => undefined);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsRead = () => {
    void notificationService.markAllRead().catch(() => undefined);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    toast.success('All notifications marked as read');
  };

  const snoozeNotification = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    toast.info('Reminder snoozed for 15 minutes');
  };

  const toggleCareGrant = (grantId: string) => {
    setCareGrants((prev) =>
      prev.map((g) => (g.id === grantId ? { ...g, active: !g.active } : g))
    );
    toast.success('Doctor access permission updated');
  };

  const updateCareGrantScopes = (grantId: string, scopes: CareGrantScope[]) => {
    setCareGrants((prev) =>
      prev.map((g) => (g.id === grantId ? { ...g, scopes, active: scopes.length > 0 } : g))
    );
    toast.success('CareGrant scopes saved');
  };

  const verifyDoctor = (userId: string) => {
    void adminService.verifyDoctor(userId, 'APPROVED').catch(() => undefined);
    setAdminUsers((prev) =>
      prev.map((u) =>
        u.id === userId ? { ...u, doctorVerified: true, status: 'ACTIVE' } : u
      )
    );
    toast.success('Doctor account verified');
  };

  const toggleUserStatus = (userId: string) => {
    const target = adminUsers.find((u) => u.id === userId);
    const nextStatus = target?.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    void adminService.setUserStatus(userId, nextStatus).catch(() => undefined);
    setAdminUsers((prev) =>
      prev.map((u) =>
        u.id === userId ? { ...u, status: nextStatus } : u
      )
    );
    toast.success('User status updated');
  };

  return (
    <AppDataContext.Provider
      value={{
        apiConnected,
        capsules,
        doses,
        predictions,
        symptoms,
        timeline,
        doctors,
        appointments,
        hospitals,
        notifications,
        calendarEvents,
        conversations,
        careGrants,
        assignedRangers,
        adminUsers,
        systemJobs,
        auditLogs,
        googleCalendarConnected,
        setGoogleCalendarConnected,
        updateDoseStatus,
        addCapsule,
        updateCapsuleStatus,
        logAndAssessSymptom,
        sendAssistantMessage,
        createConversation,
        bookAppointment,
        updateAppointmentStatus,
        markNotificationRead,
        markAllNotificationsRead,
        snoozeNotification,
        toggleCareGrant,
        updateCareGrantScopes,
        verifyDoctor,
        toggleUserStatus,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
};

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
