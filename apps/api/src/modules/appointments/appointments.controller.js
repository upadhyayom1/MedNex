import { sendPaged, sendSuccess } from '../../common/response.js';
import { AppointmentService } from './appointments.service.js';

export class AppointmentsController {
  constructor(service = new AppointmentService()) {
    this.service = service;
  }

  bookAppointment = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.book(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 201);
  };

  listAppointments = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.list(req.auth, query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  getAppointment = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.get(req.auth, params.id);
    sendSuccess(req, res, data, 200);
  };

  rescheduleAppointment = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.reschedule(req.auth, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  confirmAppointment = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.confirm(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  cancelAppointment = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.cancel(req.auth, params.id, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  completeAppointment = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.complete(req.auth.userId, params.id, req.requestId, req.validated.body?.note);
    sendSuccess(req, res, data, 200);
  };

  addAppointmentNote = async (req, res) => {
    const params = req.validated.params;
    const body = req.validated.body;
    const data = await this.service.addNote(req.auth.userId, params.id, body, req.requestId);
    sendSuccess(req, res, data, 201);
  };
}
