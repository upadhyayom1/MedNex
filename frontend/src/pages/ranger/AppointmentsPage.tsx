import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarClock, MapPin, Plus, Video, XCircle } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { AppointmentStatus } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { formatInTimezone } from '@/utils/date';

export const AppointmentsPage: React.FC = () => {
  const { user } = useAuth();
  const { appointments, doctors, bookAppointment, updateAppointmentStatus } = useAppData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<'ALL' | AppointmentStatus>('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const [selectedDoctorId, setSelectedDoctorId] = useState(doctors[0]?.id || '');
  const [dateTime, setDateTime] = useState(() =>
    new Date(Date.now() + 86400_000).toISOString().slice(0, 16)
  );
  const [mode, setMode] = useState<'TELEHEALTH' | 'IN_PERSON'>('TELEHEALTH');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      const docId = searchParams.get('doctorId');
      if (docId) setSelectedDoctorId(docId);
      setModalOpen(true);
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const filtered = useMemo(() => {
    if (tab === 'ALL') return appointments;
    return appointments.filter((a) => a.status === tab);
  }, [appointments, tab]);

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    const doc = doctors.find((d) => d.id === selectedDoctorId) || doctors[0];
    if (!doc || !reason.trim()) return;
    bookAppointment({
      doctorId: doc.id,
      doctorName: doc.fullName,
      specialization: doc.specialization,
      rangerId: user?.id,
      rangerName: user?.fullName,
      dateTime: new Date(dateTime).toISOString(),
      location: mode === 'TELEHEALTH' ? 'Secure Telehealth Channel' : doc.clinicName,
      mode,
      reason: reason.trim(),
    });
    setReason('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Appointments</h2>
          <p className="text-sm text-[#94A3B8]">
            Book, reschedule, or manage your upcoming and completed consultations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-4 py-2.5 text-sm font-semibold text-[#080D18]"
        >
          <Plus className="h-4 w-4" /> Book Appointment
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'CONFIRMED', 'PENDING', 'COMPLETED', 'CANCELLED'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
              tab === t
                ? 'border-[#00D4FF]/40 bg-[#00D4FF]/15 text-[#00D4FF]'
                : 'border-slate-800 bg-[#101827] text-[#94A3B8]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((apt) => (
          <div
            key={apt.id}
            className="med-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                  {apt.doctorName}
                </h3>
                <StatusBadge
                  label={apt.status}
                  variant={
                    apt.status === 'CONFIRMED'
                      ? 'success'
                      : apt.status === 'PENDING'
                      ? 'warning'
                      : apt.status === 'CANCELLED'
                      ? 'danger'
                      : 'info'
                  }
                />
              </div>
              <p className="text-xs text-[#00D4FF]">{apt.specialization}</p>
              <p className="text-xs text-[#94A3B8]">{apt.reason}</p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#94A3B8]">
                <span className="flex items-center gap-1 font-mono text-[#F8FAFC]">
                  <CalendarClock className="h-3.5 w-3.5 text-[#00D4FF]" />
                  {formatInTimezone(apt.dateTime)}
                </span>
                <span className="flex items-center gap-1">
                  {apt.mode === 'TELEHEALTH' ? (
                    <Video className="h-3.5 w-3.5 text-[#3478F6]" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 text-[#3478F6]" />
                  )}
                  {apt.location}
                </span>
              </div>
            </div>

            {(apt.status === 'PENDING' || apt.status === 'CONFIRMED') && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateAppointmentStatus(apt.id, 'CANCELLED')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-1.5 text-xs font-medium text-[#F87171]"
                >
                  <XCircle className="h-3.5 w-3.5" /> Cancel
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Book Clinical Consultation"
        subtitle="Select a verified doctor, slot, and consultation mode."
      >
        <form onSubmit={handleBook} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8]">Doctor</label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} — {d.specialization}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Date & Time</label>
              <input
                type="datetime-local"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'TELEHEALTH' | 'IN_PERSON')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              >
                <option value="TELEHEALTH">Telehealth</option>
                <option value="IN_PERSON">In-Person Clinic</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8]">Reason for Visit</label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe what you would like to discuss..."
              className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-5 py-2 text-xs font-semibold text-[#080D18]"
            >
              Confirm Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
