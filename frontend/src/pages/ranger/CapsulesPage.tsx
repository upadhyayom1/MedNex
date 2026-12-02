import { toast } from 'sonner';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Archive, Eye, Pause, Pill, Play, Plus, Search } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { CapsuleStatus } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { EmptyState } from '@/components/common/EmptyState';
import { TIMEZONES } from '@/constants';
import { formatInTimezone, localDateInput } from '@/utils/date';
import { useAuth } from '@/context/AuthContext';

const capsuleSchema = z.object({
  name: z.string().min(2, 'Capsule name is required'),
  strength: z.string().min(1, 'Strength is required'),
  dosageQuantity: z.coerce.number().min(1, 'Minimum quantity is 1'),
  unit: z.string().min(1, 'Unit is required'),
  route: z.string().min(1, 'Route is required'),
  instructions: z.string().trim().min(1, 'Enter the instructions on your prescription').max(500),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().optional(),
  frequency: z.enum(['DAILY', 'TWICE_DAILY', 'WEEKLY', 'AS_NEEDED']),
  doseTime: z.string(),
  timezone: z.string().min(1),
  prescribingDoctor: z.string().optional(),
  reminderEnabled: z.boolean(),
});

type CapsuleForm = z.infer<typeof capsuleSchema>;

export const CapsulesPage: React.FC = () => {
  const { user } = useAuth();
  const timezone = user?.timezone ?? 'Asia/Kolkata';
  const availableTimezones = [...new Set([timezone, ...TIMEZONES])];
  const { capsules, addCapsule, updateCapsuleStatus } = useAppData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<CapsuleStatus>('ACTIVE');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setModalOpen(true);
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CapsuleForm>({
    resolver: zodResolver(capsuleSchema),
    defaultValues: {
      dosageQuantity: 1,
      unit: 'Capsule',
      route: 'Oral',
      frequency: 'DAILY',
      doseTime: '08:00',
      startDate: localDateInput(new Date(), timezone),
      timezone,
      reminderEnabled: true,
    },
  });

  const selectedFrequency = watch('frequency');

  const filtered = useMemo(() => {
    return capsules.filter(
      (c) =>
        c.status === activeTab &&
        (c.name.toLowerCase().includes(search.toLowerCase()) ||
          (c.prescribingDoctor || '').toLowerCase().includes(search.toLowerCase()))
    );
  }, [capsules, activeTab, search]);

  const onSubmit = async (values: CapsuleForm) => {
    const doseTimes = values.frequency === 'AS_NEEDED' ? [] : values.doseTime.split(/[ ,]+/).filter(Boolean);
    const expectedTimes = values.frequency === 'TWICE_DAILY' ? 2 : 1;
    if (values.frequency !== 'AS_NEEDED' && (
      new Set(doseTimes).size !== expectedTimes || doseTimes.length !== expectedTimes ||
      doseTimes.some((time) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    )) {
      toast.error(values.frequency === 'TWICE_DAILY' ? 'Enter two distinct dose times, such as 08:00, 20:00' : 'Enter a valid dose time');
      return;
    }
    const startDay = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(new Date(values.startDate));
    try {
      await addCapsule({ ...values, doseTimes, specificDays: values.frequency === 'WEEKLY' ? [startDay] : [] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to save the capsule');
      return;
    }
    reset();
    setModalOpen(false);
    setActiveTab('ACTIVE');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E8E8] pb-5">
        <div>
          <span className="editorial-kicker">Medication Directory</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            Power Capsules & Schedules
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            Review active prescriptions, pause temporary supplements, or archive completed courses.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#07858A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#05696D] shrink-0"
        >
          <Plus className="h-4 w-4" /> Add Power Capsule
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex rounded-full border border-[#E5E8E8] bg-white p-1">
          {(['ACTIVE', 'PAUSED', 'ARCHIVED'] as CapsuleStatus[]).map((tab) => {
            const count = capsules.filter((c) => c.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === tab
                    ? 'bg-[#07858A] text-white'
                    : 'text-[#666666] hover:text-[#171717]'
                }`}
              >
                {tab.charAt(0) + tab.slice(1).toLowerCase()} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666666]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by capsule or clinician..."
            className="w-full rounded-full border border-[#D1D5DB] bg-white py-2 pl-9 pr-4 text-sm text-[#171717] placeholder-[#666666] focus:border-[#07858A]"
          />
        </div>
      </div>

      {/* Capsule Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Pill}
          title={`No ${activeTab.toLowerCase()} capsules`}
          description="Add a new Power Capsule or switch tabs to review paused or archived items."
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-full bg-[#07858A] px-4 py-2 text-xs font-semibold text-white"
            >
              Add Capsule
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((cap) => (
            <article key={cap.id} className="med-card rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E4F1F3] border border-[#B6DCE0] text-[#07858A]">
                      <Pill className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-serif-editorial text-lg font-semibold text-[#171717]">
                        {cap.name}
                      </h3>
                      <p className="text-xs text-[#666666]">
                        {cap.strength} • {cap.dosageQuantity} {cap.unit}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    label={cap.status}
                    variant={
                      cap.status === 'ACTIVE'
                        ? 'success'
                        : cap.status === 'PAUSED'
                        ? 'warning'
                        : 'neutral'
                    }
                  />
                </div>

                <div className="mt-4 space-y-1.5 border-t border-[#E5E8E8] pt-3 text-xs text-[#666666]">
                  <p>
                    <strong className="text-[#171717]">Schedule:</strong>{' '}
                    {cap.frequency.replaceAll('_', ' ')}{cap.doseTimes.length ? ` (${cap.doseTimes.join(', ')})` : ''}
                  </p>
                  {cap.nextScheduledDose && cap.status === 'ACTIVE' && (
                    <p>
                      <strong className="text-[#171717]">Next Dose:</strong>{' '}
                      <span className="font-semibold text-[#07858A]">
                        {formatInTimezone(cap.nextScheduledDose)}
                      </span>
                    </p>
                  )}
                  {cap.prescribingDoctor && (
                    <p>
                      <strong className="text-[#171717]">Prescriber:</strong> {cap.prescribingDoctor}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E8E8] pt-3">
                <Link
                  to={`/capsules/${cap.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#171717] hover:border-[#07858A] hover:text-[#07858A]"
                >
                  <Eye className="h-3.5 w-3.5" /> Read Guide
                </Link>

                <div className="flex items-center gap-1.5">
                  {cap.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => updateCapsuleStatus(cap.id, 'pause')}
                      className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-xs font-semibold text-[#B45309]"
                    >
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </button>
                  )}
                  {cap.status === 'PAUSED' && (
                    <button
                      type="button"
                      onClick={() => updateCapsuleStatus(cap.id, 'resume')}
                      className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#15803D]"
                    >
                      <Play className="h-3.5 w-3.5" /> Resume
                    </button>
                  )}
                  {cap.status !== 'ARCHIVED' && (
                    <button
                      type="button"
                      onClick={() => updateCapsuleStatus(cap.id, 'archive')}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E5E8E8] px-3 py-1.5 text-xs font-semibold text-[#666666] hover:text-[#171717]"
                    >
                      <Archive className="h-3.5 w-3.5" /> Archive
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add Capsule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add New Power Capsule"
        subtitle="Configure dosage, schedule, timezone, and reminder preferences."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Capsule Name</label>
              <input
                type="text"
                placeholder="Medication name on the label"
                {...register('name')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              />
              {errors.name && <p className="mt-1 text-xs text-[#B91C1C]">{errors.name.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Strength</label>
              <input
                type="text"
                placeholder="e.g. 500 mg"
                {...register('strength')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              />
              {errors.strength && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.strength.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Quantity</label>
              <input
                type="number"
                min={1}
                {...register('dosageQuantity')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Unit</label>
              <select
                {...register('unit')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              >
                <option value="Capsule">Capsule</option>
                <option value="Tablet">Tablet</option>
                <option value="Softgel">Softgel</option>
                <option value="ml">ml</option>
                <option value="Puff">Puff</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Route</label>
              <select
                {...register('route')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              >
                <option value="Oral">Oral</option>
                <option value="Inhalation">Inhalation</option>
                <option value="Topical">Topical</option>
                <option value="Injection">Injection</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Frequency</label>
              <select
                {...register('frequency')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              >
                <option value="DAILY">Daily</option>
                <option value="TWICE_DAILY">Twice Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="AS_NEEDED">As Needed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Dose Time</label>
              <input
                type={selectedFrequency === 'TWICE_DAILY' ? 'text' : 'time'}
                placeholder="08:00, 20:00"
                disabled={selectedFrequency === 'AS_NEEDED'}
                {...register('doseTime')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Timezone</label>
              <select
                {...register('timezone')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              >
                {availableTimezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#171717]">Start Date</label>
              <input
                type="date"
                {...register('startDate')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171717]">
                Prescribing Doctor (Optional)
              </label>
              <input
                type="text"
                placeholder="Clinician name"
                {...register('prescribingDoctor')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#171717]">Instructions</label>
            <textarea
              rows={2}
              placeholder="Instructions on your prescription"
              {...register('instructions')}
              className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
            />
            {errors.instructions && <p className="mt-1 text-xs text-[#B91C1C]">{errors.instructions.message}</p>}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#666666]">
            <input type="checkbox" {...register('reminderEnabled')} className="h-4 w-4 accent-[#07858A]" />
            Enable scheduled dose reminders
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-full border border-[#D1D5DB] px-4 py-2 text-xs font-semibold text-[#666666]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-full bg-[#07858A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#05696D]"
            >
              Save Capsule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
