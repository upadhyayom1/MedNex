CREATE TYPE "AppointmentMode" AS ENUM ('TELEHEALTH', 'IN_PERSON');

ALTER TABLE "appointments" ADD COLUMN "mode" "AppointmentMode" NOT NULL DEFAULT 'TELEHEALTH';
