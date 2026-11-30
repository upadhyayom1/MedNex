import React, { useState } from 'react';
import { CalendarClock, CheckCircle2, FileText, XCircle } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatInTimezone } from '@/utils/date';
import { Modal } from '@/components/common/Modal';
import { doctorService } from '@/services/api';
import { toast } from 'sonner';

export const DoctorAppointmentsPage: React.FC = () => {
  const { appointments, updateAppointmentStatus } = useAppData();
  const [noteModalId, setNoteModalId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');

  const saveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteModalId) return;
    updateAppointmentStatus(noteModalId, 'COMPLETED', noteText);
    setNoteModalId(null);
    setNoteText('');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E0D5] pb-5">
        <span className="editorial-kicker">Consultation Queue</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
          Patient Appointments
        </h2>
        <p className="mt-1 text-sm text-[#415953]">
          Confirm requested visits, complete appointments, and record authorized consultation notes.
        </p>
      </div>

      <div className="space-y-3">
        {appointments.map((apt) => (
          <article
            key={apt.id}
            className="med-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="font-serif-editorial text-lg font-semibold text-[#16302B]">
                  {apt.rangerName || 'Ranger Member'}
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
              <p className="text-sm text-[#415953]">{apt.reason}</p>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0E7C7B]">
                <CalendarClock className="h-3.5 w-3.5" /> {formatInTimezone(apt.dateTime)} •{' '}
                {apt.mode}
              </p>
              {apt.notes && (
                <p className="mt-2 rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] px-3 py-2 text-xs text-[#415953]">
                  <strong className="text-[#16302B]">Clinical Note: </strong>
                  {apt.notes}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {apt.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    onClick={() => updateAppointmentStatus(apt.id, 'CONFIRMED')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#0E7C7B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A6261]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAppointmentStatus(apt.id, 'CANCELLED')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#F2BEBE] bg-[#FCECEC] px-3.5 py-1.5 text-xs font-semibold text-[#B33A3A]"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Decline
                  </button>
                </>
              )}
              {apt.status === 'CONFIRMED' && (
                <button
                  type="button"
                  onClick={() => {
                    setNoteModalId(apt.id);
                    setNoteText(apt.notes || '');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#B7D9D7] bg-[#E8F3F2] px-3.5 py-1.5 text-xs font-semibold text-[#0E7C7B]"
                >
                  <FileText className="h-3.5 w-3.5" /> Complete & Add Note
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      <Modal
        open={Boolean(noteModalId)}
        onClose={() => setNoteModalId(null)}
        title="Complete Consultation & Record Note"
      >
        <form onSubmit={saveNote} className="space-y-4">
          <textarea
            rows={4}
            required
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Enter authorized consultation summary note..."
            className="w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] p-3 text-sm text-[#16302B]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNoteModalId(null)}
              className="rounded-full border border-[#CBD4CE] px-4 py-2 text-xs font-semibold text-[#415953]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0E7C7B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0A6261]"
            >
              Save & Complete
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const DoctorAvailabilityPage: React.FC = () => {
  const [slots, setSlots] = useState([
    'Mon 09:00 AM – 01:00 PM',
    'Tue 02:00 PM – 06:00 PM',
    'Thu 10:00 AM – 04:00 PM',
    'Fri 09:30 AM – 01:30 PM',
  ]);
  const [newSlot, setNewSlot] = useState('');

  const addSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlot.trim()) return;
    const next = [...slots, newSlot.trim()];
    setSlots(next);
    setNewSlot('');
    await doctorService.updateAvailability(next).catch(() => undefined);
    toast.success('Availability window saved');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-[#E5E0D5] pb-5">
        <span className="editorial-kicker">Weekly Clinic Hours</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
          Availability Management
        </h2>
        <p className="mt-1 text-sm text-[#415953]">
          Set recurring weekly windows visible to Rangers booking visits.
        </p>
      </div>

      <form onSubmit={addSlot} className="flex gap-2">
        <input
          type="text"
          value={newSlot}
          onChange={(e) => setNewSlot(e.target.value)}
          placeholder="e.g. Wed 01:00 PM – 05:00 PM"
          className="flex-1 rounded-full border border-[#CBD4CE] bg-white px-4 py-2 text-sm text-[#16302B]"
        />
        <button
          type="submit"
          className="rounded-full bg-[#0E7C7B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0A6261]"
        >
          Add Window
        </button>
      </form>

      <div className="space-y-2.5">
        {slots.map((slot) => (
          <div
            key={slot}
            className="med-card rounded-xl px-4 py-3 flex items-center justify-between text-sm"
          >
            <span className="text-xs font-semibold text-[#16302B]">{slot}</span>
            <button
              type="button"
              onClick={() => setSlots((prev) => prev.filter((x) => x !== slot))}
              className="text-xs font-semibold text-[#B33A3A] hover:underline"
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const DoctorProfileSettingsPage: React.FC = () => {
  const { user, updateUser } = useAuth();
  const [specialization, setSpecialization] = useState(
    user?.specialization || 'Internal Medicine & Telemetry'
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-[#E5E0D5] pb-5">
        <span className="editorial-kicker">Public Directory Profile</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
          Clinician Profile & Verification
        </h2>
        <p className="mt-1 text-sm text-[#415953]">
          Manage your public directory information. Credential edits may trigger re-verification.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateUser({ specialization });
          toast.success('Doctor profile updated');
        }}
        className="med-card rounded-2xl p-6 space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-[#16302B]">Full Name</label>
          <input
            type="text"
            value={user?.fullName || ''}
            disabled
            className="mt-1 w-full rounded-xl border border-[#E5E0D5] bg-[#F3F1EC] px-3 py-2 text-sm text-[#415953]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#16302B]">Specialization</label>
          <input
            type="text"
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
          />
        </div>
        <button
          type="submit"
          className="rounded-full bg-[#0E7C7B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0A6261]"
        >
          Save Profile
        </button>
      </form>
    </div>
  );
};
