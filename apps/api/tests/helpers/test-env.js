process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://mednex:mednex@localhost:5432/mednex_test?schema=public';
process.env.DIRECT_URL = process.env.DATABASE_URL;
process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://localhost:6379';

export async function resetTestDatabase() {
  const { prisma } = await import('../../src/config/prisma.js');
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "idempotency_records",
      "audit_logs",
      "consent_records",
      "assistant_messages",
      "assistant_conversations",
      "prediction_results",
      "insight_reports",
      "calendar_event_links",
      "calendar_connections",
      "appointment_notes",
      "appointments",
      "doctor_availability_exceptions",
      "doctor_availabilities",
      "symptom_assessments",
      "symptom_revisions",
      "symptom_entries",
      "notifications",
      "push_subscriptions",
      "reminders",
      "dose_events",
      "dose_occurrences",
      "dose_schedules",
      "capsules",
      "care_grants",
      "user_sessions",
      "ranger_profiles",
      "doctor_profiles",
      "users"
    RESTART IDENTITY CASCADE;
  `);
}
