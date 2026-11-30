import React, { useState } from 'react';
import { CalendarClock, CheckCircle2, FileText, XCircle } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatInTimezone } from '@/utils/date';
import { Modal } from '@/components/common/Modal';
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
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
          Doctor Appointment Management
        </h2>
        <p className="text-sm text-[#94A3B8]">
          Confirm pending visits, complete consultations, and record clinical notes.
        </p>
      </div>

      <div className="space-y-3">
        {appointments.map((apt) => (
          <div
            key={apt.id}
            className="med-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                  {apt.rangerName || 'Ranger Unit'}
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
              <p className="text-xs text-[#94A3B8]">{apt.reason}</p>
              <p className="flex items-center gap-1.5 font-mono text-xs text-[#00D4FF]">
                <CalendarClock className="h-3.5 w-3.5" /> {formatInTimezone(apt.dateTime)} •{' '}
                {apt.mode}
              </p>
              {apt.notes && (
                <p className="mt-2 rounded-lg border border-slate-800 bg-[#0B1220] px-3 py-2 text-xs text-[#94A3B8]">
                  <span className="font-semibold text-[#F8FAFC]">Note: </span>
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
                    className="inline-flex items-center gap-1 rounded-xl bg-[#22C55E]/20 border border-[#22C55E]/40 px-3 py-1.5 text-xs font-semibold text-[#4ADE80]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAppointmentStatus(apt.id, 'CANCELLED')}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-1.5 text-xs font-medium text-[#F87171]"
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
                  className="inline-flex items-center gap-1 rounded-xl bg-[#00D4FF]/15 border border-[#00D4FF]/35 px-3 py-1.5 text-xs font-semibold text-[#00D4FF]"
                >
                  <FileText className="h-3.5 w-3.5" /> Complete & Add Note
                </button>
              )}
            </div>
          </div>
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
            placeholder="Enter authorized clinical summary note..."
            className="w-full rounded-xl border border-slate-700 bg-[#0B1220] p-3 text-sm text-[#F8FAFC]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNoteModalId(null)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-4 py-2 text-xs font-semibold text-[#080D18]"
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

  const addSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlot.trim()) return;
    setSlots((s) => [...s, newSlot.trim()]);
    setNewSlot('');
    toast.success('Availability slot added');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Availability Management</h2>
        <p className="text-sm text-[#94A3B8]">
          Configure weekly consultation windows visible to Rangers.
        </p>
      </div>

      <form onSubmit={addSlot} className="flex gap-2">
        <input
          type="text"
          value={newSlot}
          onChange={(e) => setNewSlot(e.target.value)}
          placeholder="e.g. Wed 01:00 PM – 05:00 PM"
          className="flex-1 rounded-xl border border-slate-700 bg-[#101827] px-3 py-2 text-sm text-[#F8FAFC]"
        />
        <button
          type="submit"
          className="rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-4 py-2 text-xs font-semibold text-[#080D18]"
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
            <span className="font-mono text-xs text-[#F8FAFC]">{slot}</span>
            <button
              type="button"
              onClick={() => setSlots((prev) => prev.filter((x) => x !== slot))}
              className="text-xs text-[#F87171] hover:underline"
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
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Doctor Profile</h2>
        <p className="text-sm text-[#94A3B8]">
          Manage your public clinician directory profile and specialization.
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
          <label className="block text-xs font-medium text-[#94A3B8]">Full Name</label>
          <input
            type="text"
            value={user?.fullName || ''}
            disabled
            className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B1220] px-3 py-2 text-sm text-[#94A3B8]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#94A3B8]">Specialization</label>
          <input
            type="text"
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-5 py-2 text-xs font-semibold text-[#080D18]"
        >
          Save Doctor Profile
        </button>
      </form>
    </div>
  );
};
