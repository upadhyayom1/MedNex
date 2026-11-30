import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Archive,
  Eye,
  Pause,
  Pill,
  Play,
  Plus,
  Search,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { CapsuleStatus } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { EmptyState } from '@/components/common/EmptyState';
import { TIMEZONES } from '@/constants';
import { formatInTimezone } from '@/utils/date';

const capsuleSchema = z.object({
  name: z.string().min(2, 'Capsule name is required'),
  strength: z.string().min(1, 'Strength is required'),
  dosageQuantity: z.coerce.number().min(1, 'Minimum quantity is 1'),
  unit: z.string().min(1, 'Unit is required'),
  route: z.string().min(1, 'Route is required'),
  instructions: z.string().optional(),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().optional(),
  frequency: z.enum(['DAILY', 'TWICE_DAILY', 'WEEKLY', 'AS_NEEDED']),
  doseTime: z.string().min(1, 'Dose time is required'),
  timezone: z.string().min(1),
  prescribingDoctor: z.string().optional(),
  reminderEnabled: z.boolean(),
});

type CapsuleForm = z.infer<typeof capsuleSchema>;

export const CapsulesPage: React.FC = () => {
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
    formState: { errors, isSubmitting },
  } = useForm<CapsuleForm>({
    resolver: zodResolver(capsuleSchema),
    defaultValues: {
      dosageQuantity: 1,
      unit: 'Capsule',
      route: 'Oral',
      frequency: 'DAILY',
      doseTime: '08:00',
      startDate: new Date().toISOString().slice(0, 10),
      timezone: 'Asia/Kolkata',
      reminderEnabled: true,
    },
  });

  const filtered = useMemo(() => {
    return capsules.filter(
      (c) =>
        c.status === activeTab &&
        (c.name.toLowerCase().includes(search.toLowerCase()) ||
          (c.prescribingDoctor || '').toLowerCase().includes(search.toLowerCase()))
    );
  }, [capsules, activeTab, search]);

  const onSubmit = async (values: CapsuleForm) => {
    await addCapsule({
      ...values,
      doseTimes: [values.doseTime],
      specificDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    });
    reset();
    setModalOpen(false);
    setActiveTab('ACTIVE');
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
            Power Capsule Management
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Manage active prescriptions, schedules, reminders, and archived capsules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-4 py-2.5 text-sm font-semibold text-[#080D18] shadow-[0_0_18px_rgba(0,212,255,0.22)] hover:opacity-95"
        >
          <Plus className="h-4 w-4" /> Add Power Capsule
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#101827] p-1">
          {(['ACTIVE', 'PAUSED', 'ARCHIVED'] as CapsuleStatus[]).map((tab) => {
            const count = capsules.filter((c) => c.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === tab
                    ? 'bg-[#00D4FF]/15 text-[#00D4FF] border border-[#00D4FF]/30'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search capsules or doctors..."
            className="w-full rounded-xl border border-slate-800 bg-[#101827] py-2 pl-9 pr-3 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00D4FF]/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Capsule Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Pill}
          title={`No ${activeTab.toLowerCase()} capsules`}
          description="Add a new Power Capsule or switch status tabs to inspect your regimen."
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-xl bg-[#00D4FF]/15 border border-[#00D4FF]/35 px-4 py-2 text-xs font-semibold text-[#00D4FF]"
            >
              Add Capsule
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((cap) => (
            <div key={cap.id} className="med-card rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#00D4FF]/12 border border-[#00D4FF]/30 text-[#00D4FF]">
                      <Pill className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                        {cap.name}
                      </h3>
                      <p className="text-xs font-mono text-[#94A3B8]">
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

                <div className="mt-4 space-y-1.5 text-xs text-[#94A3B8]">
                  <p>
                    <span className="text-[#64748B]">Frequency:</span>{' '}
                    <span className="text-[#F8FAFC]">{cap.frequency.replace('_', ' ')}</span> (
                    {cap.doseTimes.join(', ')})
                  </p>
                  {cap.nextScheduledDose && cap.status === 'ACTIVE' && (
                    <p>
                      <span className="text-[#64748B]">Next Dose:</span>{' '}
                      <span className="text-[#00D4FF]">{formatInTimezone(cap.nextScheduledDose)}</span>
                    </p>
                  )}
                  {cap.prescribingDoctor && (
                    <p>
                      <span className="text-[#64748B]">Clinician:</span>{' '}
                      <span className="text-[#F8FAFC]">{cap.prescribingDoctor}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <Link
                  to={`/capsules/${cap.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                >
                  <Eye className="h-3.5 w-3.5" /> View Details
                </Link>

                <div className="flex items-center gap-1.5">
                  {cap.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => updateCapsuleStatus(cap.id, 'pause')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1.5 text-xs font-medium text-[#FBBF24]"
                    >
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </button>
                  )}
                  {cap.status === 'PAUSED' && (
                    <button
                      type="button"
                      onClick={() => updateCapsuleStatus(cap.id, 'resume')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-1.5 text-xs font-medium text-[#4ADE80]"
                    >
                      <Play className="h-3.5 w-3.5" /> Resume
                    </button>
                  )}
                  {cap.status !== 'ARCHIVED' && (
                    <button
                      type="button"
                      onClick={() => updateCapsuleStatus(cap.id, 'archive')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                    >
                      <Archive className="h-3.5 w-3.5" /> Archive
                    </button>
                  )}
                </div>
              </div>
            </div>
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
              <label className="block text-xs font-medium text-[#94A3B8]">Capsule Name</label>
              <input
                type="text"
                placeholder="e.g. Morphin-D3 Complex"
                {...register('name')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              />
              {errors.name && <p className="mt-1 text-xs text-[#F87171]">{errors.name.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Strength</label>
              <input
                type="text"
                placeholder="e.g. 500 mg"
                {...register('strength')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              />
              {errors.strength && (
                <p className="mt-1 text-xs text-[#F87171]">{errors.strength.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Quantity</label>
              <input
                type="number"
                min={1}
                {...register('dosageQuantity')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Unit</label>
              <select
                {...register('unit')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              >
                <option value="Capsule">Capsule</option>
                <option value="Tablet">Tablet</option>
                <option value="Softgel">Softgel</option>
                <option value="ml">ml</option>
                <option value="Puff">Puff</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Route</label>
              <select
                {...register('route')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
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
              <label className="block text-xs font-medium text-[#94A3B8]">Frequency</label>
              <select
                {...register('frequency')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              >
                <option value="DAILY">Daily</option>
                <option value="TWICE_DAILY">Twice Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="AS_NEEDED">As Needed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Dose Time</label>
              <input
                type="time"
                {...register('doseTime')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Timezone</label>
              <select
                {...register('timezone')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">Start Date</label>
              <input
                type="date"
                {...register('startDate')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8]">
                Prescribing Doctor (Optional)
              </label>
              <input
                type="text"
                placeholder="Dr. Billy Cranston, MD"
                {...register('prescribingDoctor')}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8]">Instructions</label>
            <textarea
              rows={2}
              placeholder="Take with food and water..."
              {...register('instructions')}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-sm text-[#F8FAFC]"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <input type="checkbox" {...register('reminderEnabled')} className="h-4 w-4 rounded" />
            Enable Morphin Grid dose reminders
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-5 py-2 text-xs font-semibold text-[#080D18]"
            >
              Save Capsule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
