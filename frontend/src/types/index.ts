export type UserRole = 'RANGER' | 'DOCTOR' | 'HEALTH_ADMIN';

export interface User {
  id: string;
  rangerId: string;
  fullName: string;
  email: string;
  role: UserRole;
  timezone: string;
  avatarUrl?: string;
  healthStatus: 'OPTIMAL' | 'ATTENTION_NEEDED' | 'CRITICAL';
  notificationPreferences: {
    email: boolean;
    push: boolean;
    sms: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
    leadTimeMinutes: number;
  };
  aiConsent: boolean;
  doctorVerified?: boolean;
  specialization?: string;
}

export interface ApiEnvelope<T> {
  data: T;
  meta: {
    requestId: string;
    nextCursor?: string | null;
  };
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId?: string;
}

export type CapsuleStatus = 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
export type CapsuleFrequency = 'DAILY' | 'TWICE_DAILY' | 'WEEKLY' | 'AS_NEEDED';

export interface PowerCapsule {
  id: string;
  name: string;
  strength: string;
  dosageQuantity: number;
  unit: string;
  route: string;
  instructions: string;
  startDate: string;
  endDate?: string;
  frequency: CapsuleFrequency;
  specificDays: string[];
  doseTimes: string[];
  timezone: string;
  reminderEnabled: boolean;
  prescribingDoctor?: string;
  status: CapsuleStatus;
  nextScheduledDose?: string;
  adherenceRate?: number;
  aiExplanation?: string;
}

export type DoseStatus = 'UPCOMING' | 'OVERDUE' | 'TAKEN' | 'SKIPPED' | 'MISSED' | 'SNOOZED';

export interface DoseOccurrence {
  id: string;
  capsuleId: string;
  capsuleName: string;
  strength: string;
  dosage: string;
  scheduledAt: string; // ISO-8601
  takenAt?: string;
  status: DoseStatus;
  snoozedUntil?: string;
  note?: string;
}

export type PredictionRiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'INSUFFICIENT_DATA';

export interface MissedDosePrediction {
  id: string;
  occurrenceId: string;
  capsuleName: string;
  scheduledTime: string;
  riskLevel: PredictionRiskLevel;
  riskProbability?: number; // 0-1
  factors: string[];
  recommendation: string;
  modelVersion: string;
}

export type UrgencyLevel = 'EMERGENCY' | 'URGENT' | 'ROUTINE' | 'SELF_CARE' | 'UNCERTAIN';

export interface SymptomRecord {
  id: string;
  name: string;
  category: string;
  severity: number; // 1-10
  startDate: string;
  duration: string;
  notes?: string;
  measurements?: {
    temperature?: string;
    heartRate?: string;
    bloodPressure?: string;
  };
  assessment?: SymptomAssessment;
  createdAt: string;
}

export interface SymptomAssessment {
  id: string;
  urgency: UrgencyLevel;
  possibleExplanations: string[];
  redFlagWarnings: string[];
  recommendedNextSteps: string[];
  professionalCareRecommended: boolean;
  assessedAt: string;
  disclaimer: string;
}

export interface TimelineEvent {
  id: string;
  type:
    | 'DOSE_TAKEN'
    | 'DOSE_MISSED'
    | 'DOSE_SKIPPED'
    | 'SYMPTOM_LOGGED'
    | 'SYMPTOM_ASSESSED'
    | 'APPOINTMENT'
    | 'REMINDER_ALERT'
    | 'WEEKLY_REPORT';
  title: string;
  description: string;
  timestamp: string;
  metadata?: Record<string, string | number>;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  safetyNotice?: string;
}

export interface AssistantConversation {
  id: string;
  title: string;
  updatedAt: string;
  messages: AssistantMessage[];
}

export interface DoctorProfile {
  id: string;
  fullName: string;
  specialization: string;
  clinicName: string;
  location: string;
  verified: boolean;
  bio: string;
  experienceYears?: number;
  rating?: number;
  availableSlots: string[];
  avatarInitials: string;
}

export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export interface Appointment {
  id: string;
  doctorId: string;
  doctorName: string;
  specialization: string;
  rangerId?: string;
  rangerName?: string;
  dateTime: string;
  endTime?: string;
  location: string;
  mode: 'IN_PERSON' | 'TELEHEALTH';
  status: AppointmentStatus;
  reason: string;
  notes?: string;
}

export interface Hospital {
  id: string;
  name: string;
  address: string;
  distanceKm: number;
  phone?: string;
  emergencyAvailable: boolean;
  lat: number;
  lng: number;
  openHours: string;
}

export type CalendarEventType = 'CAPSULE' | 'APPOINTMENT' | 'MISSED_DOSE' | 'REMINDER';

export interface CalendarEvent {
  id: string;
  title: string;
  type: CalendarEventType;
  start: string;
  end?: string;
  status: string;
  editable: boolean;
  details?: string;
}

export type NotificationCategory =
  | 'UPCOMING_DOSE'
  | 'MISSED_DOSE'
  | 'HIGH_RISK_PREDICTION'
  | 'APPOINTMENT_REMINDER'
  | 'APPOINTMENT_UPDATE'
  | 'HEALTH_INSIGHT';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  snoozable?: boolean;
  occurrenceId?: string;
  actionUrl?: string;
}

export type CareGrantScope = 'SUMMARY' | 'SYMPTOMS' | 'MEDICATIONS' | 'APPOINTMENTS';

export interface CareGrant {
  id: string;
  doctorId: string;
  doctorName: string;
  specialization: string;
  scopes: CareGrantScope[];
  grantedAt: string;
  active: boolean;
}

export interface AssignedRanger {
  id: string;
  rangerId: string;
  fullName: string;
  scopes: CareGrantScope[];
  adherenceRate?: number;
  wellnessScore?: number;
  recentSymptoms?: SymptomRecord[];
  sharedCapsules?: Pick<PowerCapsule, 'id' | 'name' | 'strength' | 'status'>[];
  appointmentsCount?: number;
}

export interface AdminUserSummary {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';
  createdAt: string;
  doctorVerified?: boolean;
  specialization?: string;
}

export interface SystemJobHealth {
  name: string;
  queue: string;
  status: 'HEALTHY' | 'DEGRADED' | 'FAILED';
  lastRunAt: string;
  processedCount: number;
  failedCount: number;
}

export interface AuditLogEntry {
  id: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  timestamp: string;
  status: 'SUCCESS' | 'DENIED';
}
