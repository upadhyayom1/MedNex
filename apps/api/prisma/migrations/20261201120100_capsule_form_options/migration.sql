ALTER TYPE "RecurrenceType" ADD VALUE 'AS_NEEDED';

ALTER TABLE "capsules"
  ADD COLUMN "prescribing_doctor_name" TEXT,
  ADD COLUMN "reminder_enabled" BOOLEAN NOT NULL DEFAULT true;
