import React, { useEffect, useState } from 'react';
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

  const saveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteModalId) return;
    if (!noteText.trim() || !await updateAppointmentStatus(noteModalId, 'COMPLETED', noteText.trim())) return;
    setNoteModalId(null);
    setNoteText('');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E8E8] pb-5">
        <span className="editorial-kicker">Consultation Queue</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
          Patient Appointments
        </h2>
        <p className="mt-1 text-sm text-[#666666]">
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
                <h3 className="font-serif-editorial text-lg font-semibold text-[#171717]">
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
              <p className="text-sm text-[#666666]">{apt.reason}</p>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#07858A]">
                <CalendarClock className="h-3.5 w-3.5" /> {formatInTimezone(apt.dateTime)} •{' '}
                {apt.mode}
              </p>
              {apt.notes && (
                <p className="mt-2 rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] px-3 py-2 text-xs text-[#666666]">
                  <strong className="text-[#171717]">Clinical Note: </strong>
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
                    className="inline-flex items-center gap-1 rounded-full bg-[#07858A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAppointmentStatus(apt.id, 'CANCELLED')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-1.5 text-xs font-semibold text-[#B91C1C]"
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
                  className="inline-flex items-center gap-1 rounded-full border border-[#B6DCE0] bg-[#E4F1F3] px-3.5 py-1.5 text-xs font-semibold text-[#07858A]"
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
            className="w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] p-3 text-sm text-[#171717]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNoteModalId(null)}
              className="rounded-full border border-[#D1D5DB] px-4 py-2 text-xs font-semibold text-[#666666]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#07858A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#05696D]"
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
  const { isDemoSession } = useAuth();
  const [slots, setSlots] = useState(isDemoSession ? [
    'Mon 09:00 - 13:00', 'Tue 14:00 - 18:00', 'Thu 10:00 - 16:00', 'Fri 09:30 - 13:30',
  ] : []);
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [slotDuration, setSlotDuration] = useState(30);
  const [newSlot, setNewSlot] = useState('');
  const [saving, setSaving] = useState(!isDemoSession);
  const [loaded, setLoaded] = useState(isDemoSession);
  useEffect(() => {
    if (isDemoSession) return;
    let active = true;
    void doctorService.getAvailability().then((availability) => {
      if (!active) return;
      setSlots(availability.labels);
      setTimezone(availability.timezone);
      setSlotDuration(availability.slotDurationMinutes);
      setLoaded(true);
    }).catch((error: Error) => { if (active) toast.error(error.message); })
      .finally(() => { if (active) setSaving(false); });
    return () => { active = false; };
  }, [isDemoSession]);

  const save = async (next: string[]) => {
    if (saving || !loaded) return false;
    setSaving(true);
    try {
      await doctorService.updateAvailability(next, timezone, slotDuration);
      setSlots(next);
      toast.success('Availability saved');
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to save availability');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const addSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const slot = newSlot.trim();
    if (slot && !slots.includes(slot) && await save([...slots, slot])) setNewSlot('');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-[#E5E8E8] pb-5">
        <span className="editorial-kicker">Weekly Clinic Hours</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
          Availability Management
        </h2>
        <p className="mt-1 text-sm text-[#666666]">
          Set recurring weekly windows visible to Rangers booking visits.
        </p>
      </div>

      <form onSubmit={addSlot} className="flex gap-2">
        <input
          type="text"
          value={newSlot}
          onChange={(e) => setNewSlot(e.target.value)}
          placeholder="e.g. Wed 13:00 - 17:00"
          className="flex-1 rounded-full border border-[#D1D5DB] bg-white px-4 py-2 text-sm text-[#171717]"
        />
        <button
          type="submit"
          disabled={saving || !loaded}
          className="rounded-full bg-[#07858A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#05696D]"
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
            <span className="text-xs font-semibold text-[#171717]">{slot}</span>
            <button
              type="button"
              disabled={saving || !loaded}
              onClick={() => void save(slots.filter((x) => x !== slot))}
              className="text-xs font-semibold text-[#B91C1C] hover:underline"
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
    user?.specialization ?? ''
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-[#E5E8E8] pb-5">
        <span className="editorial-kicker">Public Directory Profile</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
          Clinician Profile & Verification
        </h2>
        <p className="mt-1 text-sm text-[#666666]">
          Manage your public directory information. Credential edits may trigger re-verification.
        </p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await doctorService.updateProfile(specialization);
            updateUser({ specialization });
            toast.success('Doctor profile updated');
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Unable to save the profile');
          }
        }}
        className="med-card rounded-2xl p-6 space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-[#171717]">Full Name</label>
          <input
            type="text"
            value={user?.fullName || ''}
            disabled
            className="mt-1 w-full rounded-xl border border-[#E5E8E8] bg-[#F7F9F9] px-3 py-2 text-sm text-[#666666]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#171717]">Specialization</label>
          <input
            type="text"
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
          />
        </div>
        <button
          type="submit"
          className="rounded-full bg-[#07858A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#05696D]"
        >
          Save Profile
        </button>
      </form>
    </div>
  );
};
