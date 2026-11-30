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
      location: mode === 'TELEHEALTH' ? 'Secure Telehealth Visit' : doc.clinicName,
      mode,
      reason: reason.trim(),
    });
    setReason('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <span className="editorial-kicker">Consultations & Visits</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
            Your Appointments
          </h2>
          <p className="mt-1 text-sm text-[#415953]">
            Request visits with verified clinicians, review upcoming schedules, or cancel bookings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#0E7C7B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0A6261] shrink-0"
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
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              tab === t
                ? 'border-[#0E7C7B] bg-[#E8F3F2] text-[#0E7C7B]'
                : 'border-[#E5E0D5] bg-white text-[#415953]'
            }`}
          >
            {t.charAt(0) + t.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((apt) => (
          <article
            key={apt.id}
            className="med-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-serif-editorial text-lg font-semibold text-[#16302B]">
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
              <p className="text-xs font-semibold text-[#0E7C7B]">{apt.specialization}</p>
              <p className="text-sm text-[#415953]">{apt.reason}</p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#415953]">
                <span className="flex items-center gap-1 font-semibold text-[#16302B]">
                  <CalendarClock className="h-3.5 w-3.5 text-[#0E7C7B]" />
                  {formatInTimezone(apt.dateTime)}
                </span>
                <span className="flex items-center gap-1">
                  {apt.mode === 'TELEHEALTH' ? (
                    <Video className="h-3.5 w-3.5 text-[#0E7C7B]" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 text-[#0E7C7B]" />
                  )}
                  {apt.location}
                </span>
              </div>
            </div>

            {(apt.status === 'PENDING' || apt.status === 'CONFIRMED') && (
              <div>
                <button
                  type="button"
                  onClick={() => updateAppointmentStatus(apt.id, 'CANCELLED')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#F2BEBE] bg-[#FCECEC] px-3.5 py-1.5 text-xs font-semibold text-[#B33A3A]"
                >
                  <XCircle className="h-3.5 w-3.5" /> Cancel Visit
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Book Clinical Consultation"
        subtitle="Select a verified doctor, preferred time slot, and visit mode."
      >
        <form onSubmit={handleBook} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#16302B]">Clinician</label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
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
              <label className="block text-xs font-semibold text-[#16302B]">Date & Time</label>
              <input
                type="datetime-local"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#16302B]">Visit Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'TELEHEALTH' | 'IN_PERSON')}
                className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
              >
                <option value="TELEHEALTH">Telehealth Video</option>
                <option value="IN_PERSON">In-Person Clinic</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#16302B]">Reason for Visit</label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Share what you would like to discuss..."
              className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-full border border-[#CBD4CE] px-4 py-2 text-xs font-semibold text-[#415953]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0E7C7B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0A6261]"
            >
              Confirm Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
