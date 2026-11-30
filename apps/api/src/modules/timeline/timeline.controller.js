import { sendPaged } from '../../common/response.js';
import { TimelineService } from './timeline.service.js';

export class TimelineController {
  constructor(service = new TimelineService()) {
    this.service = service;
  }

  getTimeline = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth, query);
    sendPaged(req, res, items, nextCursor, 200);
  };
}
