import { sendPaged, sendSuccess } from '../../common/response.js';
import { AppointmentService } from '../appointments/appointments.service.js';
import { DoctorService } from './doctors.service.js';

export class DoctorsController {
  constructor(
    service = new DoctorService(),
    appointmentService = new AppointmentService(),
  ) {
    this.service = service;
    this.appointmentService = appointmentService;
  }

  searchDoctors = async (req, res) => {
    const query = req.validated.query;
    const { items, nextCursor } = await this.service.search(query);
    sendPaged(req, res, items, nextCursor, 200);
  };

  getDoctor = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.getPublicProfile(params.id);
    sendSuccess(req, res, data, 200);
  };

  submitDoctorOnboarding = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.submitOnboarding(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  updateDoctorProfile = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.updateProfile(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getAvailability = async (req, res) => {
    const params = req.validated.params;
    const query = req.validated.query;
    const data = await this.appointmentService.availableSlots(params.id, query);
    sendSuccess(req, res, data, 200);
  };

  getOwnAvailability = async (req, res) => {
    sendSuccess(req, res, await this.service.getOwnAvailability(req.auth.userId));
  };

  listSharedRangers = async (req, res) => {
    const { items, nextCursor } = await this.service.listSharedRangers(req.auth.userId, req.validated.query);
    sendPaged(req, res, items, nextCursor);
  };

  setAvailability = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.setAvailability(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  addAvailabilityException = async (req, res) => {
    const body = req.validated.body;
    const data = await this.service.addException(req.auth.userId, body, req.requestId);
    sendSuccess(req, res, data, 201);
  };

  removeAvailabilityException = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.removeException(req.auth.userId, params.id, req.requestId);
    sendSuccess(req, res, data, 200);
  };

  getSharedRangerSummary = async (req, res) => {
    const params = req.validated.params;
    const data = await this.service.getSharedSummary(req.auth.userId, params.rangerId);
    sendSuccess(req, res, data, 200);
  };
}
