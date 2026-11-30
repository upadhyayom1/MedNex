import { prisma } from '../../config/prisma.js';
import { PredictionService } from '../../modules/predictions/predictions.service.js';

export async function runPredictionsJob(jobData = {}, deps = {}) {
  const service = deps.predictionService ?? new PredictionService();
  if (jobData.rangerId) {
    return service.refreshForRanger(jobData.rangerId, { requestId: jobData.requestId });
  }

  const rangers = await prisma.user.findMany({
    where: { role: 'RANGER', status: 'ACTIVE' },
    select: { id: true },
    take: 500,
  });

  let totalProcessed = 0;
  for (const r of rangers) {
    const res = await service.refreshForRanger(r.id).catch(() => ({ processed: 0 }));
    totalProcessed += res.processed;
  }
  return { rangersProcessed: rangers.length, predictionsCreated: totalProcessed };
}
