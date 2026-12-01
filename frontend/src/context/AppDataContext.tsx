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
  calendarService,
  careGrantService,
  CheckSymptomPayload,
  doctorService,
  doseService,
  healthService,
  hospitalService,
  notificationService,
  predictionService,
  symptomService,
  timelineService,
  profileExport,
} from '@/services/api';
import { useAuth } from './AuthContext';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

interface AppDataContextValue {
  apiConnected: boolean;
  isHydrating: boolean;
  capsules: PowerCapsule[];
  doses: DoseOccurrence[];
  todayDoses: DoseOccurrence[];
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
  setGoogleCalendarConnected: (val: boolean) => Promise<boolean>;
  syncGoogleCalendar: () => Promise<boolean>;
  completeCalendarConnection: (code: string, state: string) => Promise<void>;
  exportHealthData: () => Promise<void>;
  updateDoseStatus: (doseId: string, action: 'take' | 'skip' | 'snooze' | 'correct', statusOverride?: DoseStatus) => Promise<void>;
  addCapsule: (payload: Partial<PowerCapsule>) => Promise<PowerCapsule>;
  updateCapsuleStatus: (id: string, action: 'pause' | 'resume' | 'archive') => Promise<void>;
  logAndAssessSymptom: (payload: CheckSymptomPayload) => Promise<SymptomRecord>;
  sendAssistantMessage: (conversationId: string, content: string) => Promise<void>;
  createConversation: () => Promise<string>;
  bookAppointment: (payload: Omit<Appointment, 'id' | 'status'>) => Promise<boolean>;
  updateAppointmentStatus: (id: string, status: Appointment['status'], notes?: string) => Promise<boolean>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  snoozeNotification: (id: string) => void;
  toggleCareGrant: (grantId: string) => void;
  updateCareGrantScopes: (grantId: string, scopes: CareGrantScope[]) => void;
  verifyDoctor: (userId: string, decision?: 'APPROVED' | 'REJECTED') => void;
  toggleUserStatus: (userId: string) => void;
  refreshNearbyHospitals: (lat: number, lon: number) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | undefined>(undefined);

const DEFAULT_GRANT_SCOPES: CareGrantScope[] = ['SUMMARY'];

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isDemoSession } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;
  useEffect(() => () => {
    if (!userId) return;
    for (const key of ['health', 'appointment-slots', 'doctor-profile-slots']) {
      queryClient.removeQueries({ queryKey: [key, userId] });
    }
  }, [queryClient, userId]);
  return <SessionDataProvider key={`${user?.id ?? 'guest'}:${isDemoSession}`}>{children}</SessionDataProvider>;
};

const SessionDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isDemoSession } = useAuth();
  const queryClient = useQueryClient();
  const [apiConnected, setApiConnected] = useState(false);
  const [isHydrating, setIsHydrating] = useState(Boolean(user && !isDemoSession));
  const [capsules, setCapsules] = useState(isDemoSession ? INITIAL_CAPSULES : []);
  const [doses, setDoses] = useState(isDemoSession ? INITIAL_DOSES : []);
  const [todayDoses, setTodayDoses] = useState(isDemoSession ? INITIAL_DOSES : []);
  const [predictions, setPredictions] = useState(isDemoSession ? INITIAL_PREDICTIONS : []);
  const [symptoms, setSymptoms] = useState(isDemoSession ? INITIAL_SYMPTOMS : []);
  const [timeline, setTimeline] = useState(isDemoSession ? INITIAL_TIMELINE : []);
  const [doctors, setDoctors] = useState(isDemoSession ? INITIAL_DOCTORS : []);
  const [appointments, setAppointments] = useState(isDemoSession ? INITIAL_APPOINTMENTS : []);
  const [hospitals, setHospitals] = useState(isDemoSession ? INITIAL_HOSPITALS : []);
  const [notifications, setNotifications] = useState(isDemoSession ? INITIAL_NOTIFICATIONS : []);
  const [conversations, setConversations] = useState(isDemoSession ? INITIAL_CONVERSATIONS : []);
  const [careGrants, setCareGrants] = useState(isDemoSession ? INITIAL_CARE_GRANTS : []);
  const [assignedRangers, setAssignedRangers] = useState(isDemoSession ? INITIAL_ASSIGNED_RANGERS : []);
  const [adminUsers, setAdminUsers] = useState(isDemoSession ? INITIAL_ADMIN_USERS : []);
  const [systemJobs, setSystemJobs] = useState(isDemoSession ? INITIAL_JOBS : []);
  const [auditLogs, setAuditLogs] = useState(isDemoSession ? INITIAL_AUDIT_LOGS : []);
  const [googleCalendarConnected, setCalendarConnected] = useState(isDemoSession);
  const userId = user?.id;
  const role = user?.role;
  const verified = user?.doctorVerified;

  useEffect(() => {
    let active = true;
    void healthService.checkLive().then((connected) => { if (active) setApiConnected(connected); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!userId || isDemoSession) return;
    let active = true;
    const load = <T,>(request: Promise<T>, apply: (value: T) => void) =>
      request.then((value) => { if (active) apply(value); });
    const loadRoleData = async () => {
      const requests: Promise<void>[] = [];
      if (role === 'RANGER') {
        const directory = doctorService.list();
        requests.push(
          load(directory, setDoctors),
          load(directory.then(careGrantService.list), setCareGrants),
          load(capsuleService.list(), setCapsules),
          load(doseService.list(), setDoses),
          load(doseService.getToday(), setTodayDoses),
          load(symptomService.list(), setSymptoms),
          load(timelineService.list(), setTimeline),
          load(predictionService.getUpcoming(), setPredictions),
          load(appointmentService.list(), setAppointments),
          load(notificationService.list(), setNotifications),
          load(assistantService.listConversations(), setConversations),
          load(calendarService.getConnection(), (connection) => setCalendarConnected(connection.connected)),
        );
      } else if (role === 'DOCTOR') {
        requests.push(load(appointmentService.list(), setAppointments), load(notificationService.list(), setNotifications));
        if (verified) requests.push(load(doctorService.getAssignedRangers(), setAssignedRangers));
      } else if (role === 'HEALTH_ADMIN') {
        requests.push(
          load(adminService.getUsers(), setAdminUsers),
          load(adminService.getJobsHealth(), setSystemJobs),
          load(adminService.getAuditLogs(), setAuditLogs),
        );
      }
      const results = await Promise.allSettled(requests);
      if (!active) return;
      setIsHydrating(false);
      const failure = results.find((result) => result.status === 'rejected');
      if (failure) toast.error(`Some data could not load. ${errorMessage(failure.reason)}`);
    };
    void loadRoleData();
    return () => { active = false; };
  }, [userId, role, verified, isDemoSession]);

  useEffect(() => {
    if (!userId || isDemoSession || (role !== 'RANGER' && role !== 'DOCTOR')) return;
    let active = true;
    const refreshNotifications = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const updated = await notificationService.list();
        if (active) setNotifications((previous) => {
          const read = new Set(previous.filter((item) => item.read).map((item) => item.id));
          return updated.map((item) => read.has(item.id) ? { ...item, read: true } : item);
        });
      } catch {
        // Keep the last successful result until the next background refresh.
      }
    };
    const interval = window.setInterval(refreshNotifications, 60_000);
    window.addEventListener('focus', refreshNotifications);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshNotifications);
    };
  }, [userId, role, isDemoSession]);

  const runAction = async (operation: () => Promise<void>, success?: string): Promise<boolean> => {
    try {
      await operation();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    }
  };

  const refresh = <T,>(request: Promise<T>, apply: (value: T) => void) =>
    void request.then(apply).catch((error) => toast.error(errorMessage(error)));

  const refreshRangerDerivedData = () => {
    if (isDemoSession) return;
    refresh(timelineService.list(), setTimeline);
    void queryClient.invalidateQueries({ queryKey: ['health', userId] });
  };

  const refreshNearbyHospitals = async (lat: number, lon: number) => {
    setHospitals(await hospitalService.getNearby(lat, lon));
  };

  const updateDoseStatus: AppDataContextValue['updateDoseStatus'] = async (doseId, action, statusOverride) => {
    await runAction(async () => {
      const result = await doseService.updateStatus(doseId, action, statusOverride);
      const apply = (list: DoseOccurrence[]) => list.map((dose) =>
        dose.id === doseId ? { ...dose, status: result.status, takenAt: result.takenAt, snoozedUntil: result.snoozedUntil } : dose
      );
      setDoses(apply);
      setTodayDoses(apply);
      refreshRangerDerivedData();
      if (!isDemoSession) refresh(predictionService.getUpcoming(), setPredictions);
      toast.success(`Dose marked as ${result.status.toLowerCase()}`);
    });
  };

  const refreshDoses = () => {
    if (isDemoSession) return;
    refresh(doseService.list(), setDoses);
    refresh(doseService.getToday(), setTodayDoses);
    refreshRangerDerivedData();
  };

  const addCapsule = async (payload: Partial<PowerCapsule>) => {
    const created = await capsuleService.create(payload);
    setCapsules((prev) => [created, ...prev]);
    refreshDoses();
    toast.success(`Power Capsule "${created.name}" activated`);
    return created;
  };

  const updateCapsuleStatus: AppDataContextValue['updateCapsuleStatus'] = async (id, action) => {
    await runAction(async () => {
      await capsuleService.updateStatus(id, action);
      const status = action === 'pause' ? 'PAUSED' : action === 'resume' ? 'ACTIVE' : 'ARCHIVED';
      setCapsules((prev) => prev.map((capsule) => capsule.id === id ? { ...capsule, status } : capsule));
      refreshDoses();
      toast.success(`Capsule status updated to ${status.toLowerCase()}`);
    });
  };

  const logAndAssessSymptom = async (payload: CheckSymptomPayload) => {
    const record = await symptomService.check(payload);
    setSymptoms((prev) => [record, ...prev]);
    refreshRangerDerivedData();
    if (record.assessment?.urgency === 'EMERGENCY') toast.error('Emergency warning detected. Review red-flag guidance immediately.');
    else toast.success('Symptom logged.');
    return record;
  };

  const sendAssistantMessage = async (conversationId: string, content: string) => {
    const messages = await assistantService.sendMessage(conversationId, content);
    setConversations((prev) => prev.map((c) => c.id === conversationId
      ? { ...c, updatedAt: messages.at(-1)!.timestamp, messages: [...c.messages, ...messages] } : c));
  };

  const createConversation = async () => {
    const created = await assistantService.createConversation('New Health Consultation');
    setConversations((prev) => [created, ...prev]);
    return created.id;
  };

  const bookAppointment: AppDataContextValue['bookAppointment'] = (payload) => runAction(async () => {
    const appointment = await appointmentService.book(payload);
    setAppointments((prev) => [appointment, ...prev]);
    refreshRangerDerivedData();
  }, `Appointment requested with ${payload.doctorName}`);

  const updateAppointmentStatus: AppDataContextValue['updateAppointmentStatus'] = (id, status, notes) => runAction(async () => {
    const saved = isDemoSession ? undefined : await appointmentService.update(id, status, notes);
    setAppointments((prev) => prev.map((item) => item.id === id ? saved ?? { ...item, status, notes: notes ?? item.notes } : item));
    if (role === 'RANGER') refreshRangerDerivedData();
  }, notes ? 'Appointment note saved' : `Appointment ${status.toLowerCase()}`);

  const markNotificationRead = (id: string) => {
    void runAction(async () => {
      await notificationService.markRead(id);
      setNotifications((prev) => prev.map((item) => item.id === id ? { ...item, read: true } : item));
    });
  };

  const markAllNotificationsRead = () => {
    void runAction(async () => {
      await notificationService.markAllRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    }, 'All notifications marked as read');
  };

  const snoozeNotification = (id: string) => {
    const target = notifications.find((item) => item.id === id);
    if (!target) return;
    void runAction(async () => {
      if (!isDemoSession) {
        if (!target.occurrenceId) throw new Error('The reminder has no dose to snooze');
        await doseService.updateStatus(target.occurrenceId, 'snooze');
        refreshDoses();
      }
      await notificationService.markRead(id);
      setNotifications((prev) => prev.map((item) => item.id === id ? { ...item, read: true, snoozable: false } : item));
    }, 'Reminder snoozed for 15 minutes');
  };

  const updateCareGrantScopes = (grantId: string, scopes: CareGrantScope[]) => {
    const grant = careGrants.find((item) => item.id === grantId);
    if (!grant) return;
    void runAction(async () => {
      if (!isDemoSession) await careGrantService.replace(grant.doctorId, scopes);
      setCareGrants((prev) => prev.map((item) => item.id === grantId
        ? { ...item, scopes, active: scopes.length > 0, grantedAt: item.grantedAt || new Date().toISOString() } : item));
    }, 'Care Grant permissions saved');
  };

  const toggleCareGrant = (grantId: string) => {
    const grant = careGrants.find((item) => item.id === grantId);
    if (grant) updateCareGrantScopes(grantId, grant.active ? [] : DEFAULT_GRANT_SCOPES);
  };

  const verifyDoctor = (userId: string, decision: 'APPROVED' | 'REJECTED' = 'APPROVED') => {
    void runAction(async () => {
      await adminService.verifyDoctor(userId, decision);
      if (isDemoSession) {
        setAdminUsers((prev) => prev.map((item) => item.id === userId
          ? { ...item, doctorVerified: decision === 'APPROVED', status: 'ACTIVE' } : item));
      } else {
        refresh(adminService.getUsers(), setAdminUsers);
        refresh(adminService.getAuditLogs(), setAuditLogs);
      }
    }, decision === 'APPROVED' ? 'Doctor account verified' : 'Doctor verification declined');
  };

  const toggleUserStatus = (userId: string) => {
    const account = adminUsers.find((item) => item.id === userId);
    if (!account) return;
    const status = account.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    void runAction(async () => {
      await adminService.setUserStatus(userId, status);
      if (isDemoSession) setAdminUsers((prev) => prev.map((item) => item.id === userId ? { ...item, status } : item));
      else {
        refresh(adminService.getUsers(), setAdminUsers);
        refresh(adminService.getAuditLogs(), setAuditLogs);
      }
    }, 'User status updated');
  };

  const setGoogleCalendarConnected = (connected: boolean) => runAction(async () => {
    if (!isDemoSession && connected) {
      await calendarService.connect();
      return;
    }
    if (!isDemoSession) await calendarService.disconnect();
    setCalendarConnected(connected);
  }, connected ? undefined : 'Google Calendar disconnected');

  const syncGoogleCalendar = () => runAction(async () => {
    if (!isDemoSession) await calendarService.sync();
  }, 'Google Calendar sync requested');

  const completeCalendarConnection = async (code: string, state: string) => {
    await runAction(async () => {
      await calendarService.completeConnection(code, state);
      setCalendarConnected(true);
    }, 'Google Calendar connected');
  };

  const exportHealthData = async () => {
    await runAction(async () => {
      const records = isDemoSession ? { profile: user, capsules, doses, symptoms, appointments } : await profileExport.download();
      const url = URL.createObjectURL(new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'mednex-health-data.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  };

  const calendarEvents = isDemoSession ? INITIAL_CALENDAR_EVENTS : [];

  return (
    <AppDataContext.Provider value={{
      apiConnected, isHydrating, capsules, doses, todayDoses, predictions, symptoms, timeline, doctors,
      appointments, hospitals, notifications, calendarEvents, conversations, careGrants, assignedRangers, adminUsers,
      systemJobs, auditLogs, googleCalendarConnected, setGoogleCalendarConnected, syncGoogleCalendar, completeCalendarConnection, exportHealthData,
      updateDoseStatus, addCapsule, updateCapsuleStatus, logAndAssessSymptom, sendAssistantMessage, createConversation,
      bookAppointment, updateAppointmentStatus, markNotificationRead, markAllNotificationsRead, snoozeNotification,
      toggleCareGrant, updateCareGrantScopes, verifyDoctor, toggleUserStatus, refreshNearbyHospitals,
    }}>
      {children}
    </AppDataContext.Provider>
  );
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The MedNex request failed.';
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
