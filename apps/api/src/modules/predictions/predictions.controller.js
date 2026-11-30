import { sendPaged, sendSuccess } from '../../common/response.js';
import { PredictionService } from './predictions.service.js';

export class PredictionsController {
  constructor(service = new PredictionService()) {
    this.service = service;
  }

  listUpcomingPredictions = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth.userId, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  refreshPredictions = async (req, res) => {
    const data = await this.service.enqueueRefresh(req.auth.userId, req.requestId);
    sendSuccess(req, res, data, 202);
  };

  getPrediction = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.getLatest(req.auth.userId, params.occurrenceId);
    sendSuccess(req, res, data, 200);
  };
}
