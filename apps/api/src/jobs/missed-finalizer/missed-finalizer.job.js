import { DoseService } from '../../modules/doses/doses.service.js';

export async function finalizeMissedDoseJob({ asOf = new Date(), graceMinutes = 60 } = {}) {
  const doseService = new DoseService();
  return doseService.finalizeMissedDoses({ asOf, graceMinutes });
}
