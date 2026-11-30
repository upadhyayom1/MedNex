-- CreateEnum
CREATE TYPE "Role" AS ENUM ('RANGER', 'DOCTOR', 'HEALTH_ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CareGrantScope" AS ENUM ('SUMMARY', 'SYMPTOMS', 'MEDICATIONS', 'APPOINTMENTS');

-- CreateEnum
CREATE TYPE "CapsuleStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "RecurrenceType" AS ENUM ('DAILY', 'WEEKLY', 'INTERVAL_DAYS');

-- CreateEnum
CREATE TYPE "DoseStatus" AS ENUM ('SCHEDULED', 'TAKEN', 'MISSED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "DoseEventAction" AS ENUM ('TAKEN', 'UNDO_TAKEN', 'SKIPPED', 'AUTO_MISSED', 'CORRECTED', 'SNOOZED');

-- CreateEnum
CREATE TYPE "ReminderType" AS ENUM ('UPCOMING', 'MISSED', 'HIGH_RISK_EARLY', 'SNOOZED');

-- CreateEnum
CREATE TYPE "ReminderState" AS ENUM ('PENDING', 'SENT', 'FAILED', 'CANCELLED', 'SNOOZED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'WEB_PUSH', 'BOTH');

-- CreateEnum
CREATE TYPE "DeliveryState" AS ENUM ('PENDING', 'DELIVERED', 'FAILED');

-- CreateEnum
CREATE TYPE "TriageUrgency" AS ENUM ('EMERGENCY', 'URGENT', 'ROUTINE', 'SELF_CARE', 'UNCERTAIN');

-- CreateEnum
CREATE TYPE "AssessmentStatus" AS ENUM ('COMPLETED', 'PENDING', 'FALLBACK');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('REQUESTED', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "CalendarConnectionStatus" AS ENUM ('ACTIVE', 'REVOKED', 'ERROR');

-- CreateEnum
CREATE TYPE "CalendarInternalType" AS ENUM ('DOSE', 'APPOINTMENT');

-- CreateEnum
CREATE TYPE "CalendarSyncState" AS ENUM ('SYNCED', 'PENDING', 'DELETED', 'ERROR');

-- CreateEnum
CREATE TYPE "RiskBand" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'INSUFFICIENT_DATA');

-- CreateEnum
CREATE TYPE "AssistantMessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "external_subject" TEXT,
    "role" "Role" NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "refresh_token_hash" TEXT NOT NULL,
    "token_family_id" UUID NOT NULL,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "device_name" TEXT,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "last_used_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ranger_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "display_name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "birth_year" INTEGER,
    "notification_preferences" JSONB NOT NULL DEFAULT '{}',
    "consent_flags" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ranger_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "specialization" TEXT NOT NULL,
    "license_id" TEXT NOT NULL,
    "clinic_name" TEXT NOT NULL,
    "clinic_city" TEXT,
    "clinic_address" TEXT,
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "verified_at" TIMESTAMPTZ(6),
    "verified_by_user_id" UUID,
    "verification_notes" TEXT,
    "appointment_settings" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "doctor_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_grants" (
    "id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "scope" "CareGrantScope" NOT NULL,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),

    CONSTRAINT "care_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capsules" (
    "id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "strength" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "dosage_instructions" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "notes" TEXT,
    "start_date" TEXT NOT NULL,
    "end_date" TEXT,
    "status" "CapsuleStatus" NOT NULL DEFAULT 'ACTIVE',
    "prescribing_doctor_id" UUID,
    "explanation_cache" JSONB,
    "explanation_version" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "capsules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dose_schedules" (
    "id" UUID NOT NULL,
    "capsule_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL,
    "local_times" TEXT[],
    "recurrence_type" "RecurrenceType" NOT NULL,
    "days_of_week" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "interval_days" INTEGER,
    "quantity_per_dose" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "effective_from" TIMESTAMPTZ(6) NOT NULL,
    "effective_to" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dose_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dose_occurrences" (
    "id" UUID NOT NULL,
    "capsule_id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "schedule_version" INTEGER NOT NULL,
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "local_date" TEXT NOT NULL,
    "status" "DoseStatus" NOT NULL DEFAULT 'SCHEDULED',
    "taken_at" TIMESTAMPTZ(6),
    "finalized_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dose_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dose_events" (
    "id" UUID NOT NULL,
    "occurrence_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "action" "DoseEventAction" NOT NULL,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT,
    "metadata" JSONB,

    CONSTRAINT "dose_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminders" (
    "id" UUID NOT NULL,
    "occurrence_id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "type" "ReminderType" NOT NULL,
    "planned_at" TIMESTAMPTZ(6) NOT NULL,
    "delivered_at" TIMESTAMPTZ(6),
    "state" "ReminderState" NOT NULL DEFAULT 'PENDING',
    "snooze_count" INTEGER NOT NULL DEFAULT 0,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'BOTH',
    "dedupe_key" TEXT NOT NULL,
    "schedule_version" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "read_at" TIMESTAMPTZ(6),
    "delivery_state" "DeliveryState" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "endpoint_hash" TEXT NOT NULL,
    "encrypted_payload" TEXT NOT NULL,
    "browser_meta" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "symptom_entries" (
    "id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "symptom_name" TEXT NOT NULL,
    "symptom_code" TEXT,
    "severity" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "ended_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "measured_values" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "symptom_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "symptom_revisions" (
    "id" UUID NOT NULL,
    "symptom_entry_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "previous_data" JSONB NOT NULL,
    "new_data" JSONB NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "symptom_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "symptom_assessments" (
    "id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "entry_ids" UUID[],
    "urgency" "TriageUrgency" NOT NULL,
    "possible_explanations" JSONB NOT NULL DEFAULT '[]',
    "guidance" TEXT NOT NULL,
    "rule_hits" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "model_version" TEXT NOT NULL,
    "status" "AssessmentStatus" NOT NULL DEFAULT 'COMPLETED',
    "disclaimer" TEXT NOT NULL,
    "generated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "symptom_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_availabilities" (
    "id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "timezone" TEXT NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "slot_duration_minutes" INTEGER NOT NULL DEFAULT 30,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "doctor_availabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_availability_exceptions" (
    "id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "exception_date" TEXT NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "is_available" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doctor_availability_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "start_at" TIMESTAMPTZ(6) NOT NULL,
    "end_at" TIMESTAMPTZ(6) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'REQUESTED',
    "cancelled_by_user_id" UUID,
    "cancellation_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_notes" (
    "id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "recommendation" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "appointment_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_connections" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "encrypted_refresh_token" TEXT NOT NULL,
    "scopes" TEXT[],
    "sync_token" TEXT,
    "preferences" JSONB NOT NULL DEFAULT '{}',
    "status" "CalendarConnectionStatus" NOT NULL DEFAULT 'ACTIVE',
    "connected_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "calendar_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_event_links" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "connection_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_event_id" TEXT NOT NULL,
    "internal_type" "CalendarInternalType" NOT NULL,
    "internal_id" UUID NOT NULL,
    "last_synced_version" INTEGER NOT NULL DEFAULT 1,
    "sync_state" "CalendarSyncState" NOT NULL DEFAULT 'PENDING',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "calendar_event_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prediction_results" (
    "id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "occurrence_id" UUID NOT NULL,
    "probability" DOUBLE PRECISION NOT NULL,
    "risk_band" "RiskBand" NOT NULL,
    "factors" JSONB NOT NULL DEFAULT '[]',
    "feature_snapshot" JSONB NOT NULL,
    "prediction_source" TEXT NOT NULL,
    "model_version" TEXT NOT NULL,
    "predicted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prediction_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insight_reports" (
    "id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "week_start" TIMESTAMPTZ(6) NOT NULL,
    "week_end" TIMESTAMPTZ(6) NOT NULL,
    "summary" TEXT NOT NULL,
    "adherence_metrics" JSONB NOT NULL,
    "symptom_insights" JSONB NOT NULL,
    "tips" JSONB NOT NULL DEFAULT '[]',
    "generator_version" TEXT NOT NULL,
    "model_version" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "generated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "insight_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assistant_conversations" (
    "id" UUID NOT NULL,
    "ranger_id" UUID NOT NULL,
    "title" TEXT,
    "consent_settings" JSONB NOT NULL DEFAULT '{}',
    "retention_days" INTEGER NOT NULL DEFAULT 30,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "assistant_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assistant_messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" "AssistantMessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "safety_category" TEXT,
    "suggested_actions" JSONB,
    "model_version" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6),

    CONSTRAINT "assistant_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consent_type" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "metadata" JSONB,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID,
    "actor_role" "Role",
    "object_type" TEXT NOT NULL,
    "object_id" TEXT,
    "action" TEXT NOT NULL,
    "metadata" JSONB,
    "request_id" TEXT,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
    "id" UUID NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "route" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status_code" INTEGER NOT NULL,
    "response_body" JSONB NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_external_subject_key" ON "users"("external_subject");

-- CreateIndex
CREATE UNIQUE INDEX "user_sessions_refresh_token_hash_key" ON "user_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "user_sessions_user_id_revoked_at_idx" ON "user_sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "user_sessions_token_family_id_idx" ON "user_sessions"("token_family_id");

-- CreateIndex
CREATE UNIQUE INDEX "ranger_profiles_user_id_key" ON "ranger_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "doctor_profiles_user_id_key" ON "doctor_profiles"("user_id");

-- CreateIndex
CREATE INDEX "doctor_profiles_verification_status_specialization_idx" ON "doctor_profiles"("verification_status", "specialization");

-- CreateIndex
CREATE INDEX "care_grants_ranger_id_doctor_id_scope_revoked_at_idx" ON "care_grants"("ranger_id", "doctor_id", "scope", "revoked_at");

-- CreateIndex
CREATE INDEX "care_grants_doctor_id_revoked_at_idx" ON "care_grants"("doctor_id", "revoked_at");

-- CreateIndex
CREATE INDEX "capsules_ranger_id_status_deleted_at_idx" ON "capsules"("ranger_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "dose_schedules_capsule_id_is_active_idx" ON "dose_schedules"("capsule_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "dose_schedules_capsule_id_version_key" ON "dose_schedules"("capsule_id", "version");

-- CreateIndex
CREATE INDEX "dose_occurrences_ranger_id_due_at_status_idx" ON "dose_occurrences"("ranger_id", "due_at", "status");

-- CreateIndex
CREATE INDEX "dose_occurrences_capsule_id_due_at_status_idx" ON "dose_occurrences"("capsule_id", "due_at", "status");

-- CreateIndex
CREATE UNIQUE INDEX "dose_occurrences_schedule_id_due_at_key" ON "dose_occurrences"("schedule_id", "due_at");

-- CreateIndex
CREATE INDEX "dose_events_occurrence_id_recorded_at_idx" ON "dose_events"("occurrence_id", "recorded_at");

-- CreateIndex
CREATE INDEX "dose_events_actor_user_id_recorded_at_idx" ON "dose_events"("actor_user_id", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "reminders_dedupe_key_key" ON "reminders"("dedupe_key");

-- CreateIndex
CREATE INDEX "reminders_occurrence_id_state_idx" ON "reminders"("occurrence_id", "state");

-- CreateIndex
CREATE INDEX "reminders_ranger_id_planned_at_state_idx" ON "reminders"("ranger_id", "planned_at", "state");

-- CreateIndex
CREATE INDEX "notifications_recipient_id_created_at_idx" ON "notifications"("recipient_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_recipient_id_read_at_idx" ON "notifications"("recipient_id", "read_at");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_user_id_endpoint_hash_key" ON "push_subscriptions"("user_id", "endpoint_hash");

-- CreateIndex
CREATE INDEX "symptom_entries_ranger_id_created_at_idx" ON "symptom_entries"("ranger_id", "created_at");

-- CreateIndex
CREATE INDEX "symptom_revisions_symptom_entry_id_created_at_idx" ON "symptom_revisions"("symptom_entry_id", "created_at");

-- CreateIndex
CREATE INDEX "symptom_assessments_ranger_id_generated_at_idx" ON "symptom_assessments"("ranger_id", "generated_at");

-- CreateIndex
CREATE INDEX "doctor_availabilities_doctor_id_day_of_week_is_active_idx" ON "doctor_availabilities"("doctor_id", "day_of_week", "is_active");

-- CreateIndex
CREATE INDEX "doctor_availability_exceptions_doctor_id_exception_date_idx" ON "doctor_availability_exceptions"("doctor_id", "exception_date");

-- CreateIndex
CREATE INDEX "appointments_doctor_id_start_at_idx" ON "appointments"("doctor_id", "start_at");

-- CreateIndex
CREATE INDEX "appointments_ranger_id_start_at_idx" ON "appointments"("ranger_id", "start_at");

-- CreateIndex
CREATE INDEX "appointment_notes_appointment_id_idx" ON "appointment_notes"("appointment_id");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_connections_owner_id_provider_key" ON "calendar_connections"("owner_id", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_event_links_provider_provider_event_id_key" ON "calendar_event_links"("provider", "provider_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_event_links_connection_id_internal_type_internal_i_key" ON "calendar_event_links"("connection_id", "internal_type", "internal_id");

-- CreateIndex
CREATE INDEX "prediction_results_occurrence_id_predicted_at_idx" ON "prediction_results"("occurrence_id", "predicted_at");

-- CreateIndex
CREATE INDEX "prediction_results_ranger_id_expires_at_idx" ON "prediction_results"("ranger_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "insight_reports_ranger_id_week_start_key" ON "insight_reports"("ranger_id", "week_start");

-- CreateIndex
CREATE INDEX "assistant_conversations_ranger_id_created_at_idx" ON "assistant_conversations"("ranger_id", "created_at");

-- CreateIndex
CREATE INDEX "assistant_messages_conversation_id_created_at_idx" ON "assistant_messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "consent_records_user_id_consent_type_recorded_at_idx" ON "consent_records"("user_id", "consent_type", "recorded_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_recorded_at_idx" ON "audit_logs"("actor_user_id", "recorded_at");

-- CreateIndex
CREATE INDEX "audit_logs_object_type_object_id_recorded_at_idx" ON "audit_logs"("object_type", "object_id", "recorded_at");

-- CreateIndex
CREATE INDEX "idempotency_records_expires_at_idx" ON "idempotency_records"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_records_idempotency_key_actor_user_id_route_key" ON "idempotency_records"("idempotency_key", "actor_user_id", "route");

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ranger_profiles" ADD CONSTRAINT "ranger_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_profiles" ADD CONSTRAINT "doctor_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_grants" ADD CONSTRAINT "care_grants_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_grants" ADD CONSTRAINT "care_grants_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capsules" ADD CONSTRAINT "capsules_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capsules" ADD CONSTRAINT "capsules_prescribing_doctor_id_fkey" FOREIGN KEY ("prescribing_doctor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_schedules" ADD CONSTRAINT "dose_schedules_capsule_id_fkey" FOREIGN KEY ("capsule_id") REFERENCES "capsules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_occurrences" ADD CONSTRAINT "dose_occurrences_capsule_id_fkey" FOREIGN KEY ("capsule_id") REFERENCES "capsules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_occurrences" ADD CONSTRAINT "dose_occurrences_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "dose_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_occurrences" ADD CONSTRAINT "dose_occurrences_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_events" ADD CONSTRAINT "dose_events_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "dose_occurrences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_events" ADD CONSTRAINT "dose_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "dose_occurrences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "symptom_entries" ADD CONSTRAINT "symptom_entries_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "symptom_revisions" ADD CONSTRAINT "symptom_revisions_symptom_entry_id_fkey" FOREIGN KEY ("symptom_entry_id") REFERENCES "symptom_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "symptom_revisions" ADD CONSTRAINT "symptom_revisions_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "symptom_assessments" ADD CONSTRAINT "symptom_assessments_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_availabilities" ADD CONSTRAINT "doctor_availabilities_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_availability_exceptions" ADD CONSTRAINT "doctor_availability_exceptions_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_notes" ADD CONSTRAINT "appointment_notes_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_notes" ADD CONSTRAINT "appointment_notes_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_connections" ADD CONSTRAINT "calendar_connections_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_event_links" ADD CONSTRAINT "calendar_event_links_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_event_links" ADD CONSTRAINT "calendar_event_links_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "calendar_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prediction_results" ADD CONSTRAINT "prediction_results_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prediction_results" ADD CONSTRAINT "prediction_results_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "dose_occurrences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insight_reports" ADD CONSTRAINT "insight_reports_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistant_conversations" ADD CONSTRAINT "assistant_conversations_ranger_id_fkey" FOREIGN KEY ("ranger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "assistant_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enforce unique active CareGrant per (ranger_id, doctor_id, scope)
CREATE UNIQUE INDEX "care_grants_active_unique_idx"
  ON "care_grants" ("ranger_id", "doctor_id", "scope")
  WHERE "revoked_at" IS NULL;

-- Prevent overlapping active appointments for the same doctor
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_doctor_overlap"
  EXCLUDE USING gist (
    "doctor_id" WITH =,
    tstzrange("start_at", "end_at", '[)') WITH &&
  )
  WHERE ("status" IN ('REQUESTED', 'CONFIRMED'));
