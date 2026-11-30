import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';

export const snoozeDoseParamsSchema = z.object({
  id: z.string().uuid(),
});

export const snoozeDoseBodySchema = z.object({
  minutes: z.number().int().min(5).max(120).default(15),
  reason: z.string().trim().max(300).optional(),
});

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const reminderSettingsSchema = z
  .object({
    leadMinutes: z.number().int().min(0).max(180),
    quietHoursStart: z.string().regex(hhmmRegex, 'Expected HH:mm').nullable(),
    quietHoursEnd: z.string().regex(hhmmRegex, 'Expected HH:mm').nullable(),
    channels: z.array(z.enum(['IN_APP', 'WEB_PUSH'])).min(1).max(2),
    revealMedicationNameInPush: z.boolean(),
  })
  .superRefine((val, ctx) => {
    const hasStart = val.quietHoursStart !== null;
    const hasEnd = val.quietHoursEnd !== null;
    if (hasStart !== hasEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quietHoursEnd'],
        message: 'quietHoursStart and quietHoursEnd must both be set or both be null',
      });
    }
    if (hasStart && hasEnd && val.quietHoursStart === val.quietHoursEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quietHoursEnd'],
        message: 'quietHoursStart and quietHoursEnd cannot be identical',
      });
    }
  });

openApiRegistry.register('ReminderSettings', reminderSettingsSchema);
