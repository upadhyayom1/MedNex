import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  FileCheck2,
  ServerCog,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { AuditLogEntry } from '@/types';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { formatInTimezone } from '@/utils/date';

export const AdminDashboardPage: React.FC = () => {
  const { adminUsers, systemJobs, auditLogs, verifyDoctor } = useAppData();
  const [selectedAudit, setSelectedAudit] = useState<AuditLogEntry | null>(null);

  const totalRangers = adminUsers.filter((u) => u.role === 'RANGER').length;
  const verifiedDoctors = adminUsers.filter((u) => u.role === 'DOCTOR' && u.doctorVerified).length;
  const pendingDoctors = adminUsers.filter((u) => u.status === 'PENDING_VERIFICATION');
  const failedJobs = systemJobs.reduce((acc, j) => acc + j.failedCount, 0);

  return (
    <div className="space-y-6">
      <section className="med-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="editorial-kicker">Platform Operations</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            Health Admin Operations Overview
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            Operational metrics, clinician verification, and queue health. Private clinical notes,
            symptoms, and prescriptions are strictly excluded.
          </p>
        </div>
        <StatusBadge label="Operational Metadata Only" variant="cyan" />
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Registered Users" value={adminUsers.length} subtext={`${totalRangers} Rangers`} icon={Users} accent="cyan" />
        <StatCard label="Verified Doctors" value={verifiedDoctors} subtext={`${pendingDoctors.length} pending`} icon={FileCheck2} accent="success" />
        <StatCard label="System Health" value={systemJobs.length ? systemJobs.some((job) => job.status !== 'HEALTHY') ? 'Degraded' : 'Healthy' : '—'} subtext={`${systemJobs.length} job queues`} icon={Activity} accent="blue" />
        <StatCard
          label="Failed Jobs / Syncs"
          value={failedJobs}
          subtext="Recorded in job queues"
          icon={ServerCog}
          accent={failedJobs > 5 ? 'danger' : 'warning'}
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="med-card rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
            Pending Doctor Verifications
          </h3>
          {pendingDoctors.length === 0 ? (
            <p className="text-xs text-[#666666]">All clinician applications are reviewed.</p>
          ) : (
            pendingDoctors.map((doc) => (
              <div
                key={doc.id}
                className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#171717]">{doc.fullName}</p>
                  <p className="text-xs text-[#666666]">
                    {doc.specialization} • {doc.email}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => verifyDoctor(doc.id, 'APPROVED')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#07858A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => verifyDoctor(doc.id, 'REJECTED')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="med-card rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
            Background Job & Sync Health
          </h3>
          <div className="space-y-2.5">
            {systemJobs.map((job) => (
              <div
                key={job.name}
                className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] px-4 py-3 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-semibold text-[#171717]">{job.name}</p>
                  <p className="text-[#666666]">
                    Processed: {job.processedCount} • Failed: {job.failedCount}
                  </p>
                </div>
                <StatusBadge
                  label={job.status}
                  variant={job.status === 'HEALTHY' ? 'success' : 'warning'}
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Audit Logs */}
      <section className="med-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert className="h-4 w-4 text-[#07858A]" />
          <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
            Restricted Audit Activity
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E8E8] text-[#666666] uppercase tracking-wider">
              <tr>
                <th className="pb-2.5 pr-4">Actor Role</th>
                <th className="pb-2.5 pr-4">Action</th>
                <th className="pb-2.5 pr-4">Target</th>
                <th className="pb-2.5 pr-4">Timestamp</th>
                <th className="pb-2.5">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E8E8]">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#FFFFFF]">
                  <td className="py-2.5 pr-4 font-semibold text-[#07858A]">{log.actorRole}</td>
                  <td className="py-2.5 pr-4 font-medium text-[#171717]">{log.action}</td>
                  <td className="py-2.5 pr-4 text-[#666666]">{log.targetType}</td>
                  <td className="py-2.5 pr-4 text-[#666666]">{formatInTimezone(log.timestamp)}</td>
                  <td className="py-2.5 flex items-center gap-2">
                    <StatusBadge
                      label={log.status}
                      variant={log.status === 'SUCCESS' ? 'success' : 'danger'}
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedAudit(log)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D1D5DB] px-2.5 py-0.5 text-[11px] font-semibold text-[#666666] hover:text-[#171717]"
                    >
                      <Eye className="h-3 w-3" /> Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={Boolean(selectedAudit)}
        onClose={() => setSelectedAudit(null)}
        title="Audit Event Metadata"
        subtitle="Operational metadata only — clinical payloads are never exposed."
      >
        {selectedAudit && (
          <pre className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-4 font-mono text-xs text-[#171717] overflow-x-auto">
            {JSON.stringify(
              {
                id: selectedAudit.id,
                actorRole: selectedAudit.actorRole,
                action: selectedAudit.action,
                targetType: selectedAudit.targetType,
                timestamp: selectedAudit.timestamp,
                outcome: selectedAudit.status,
                clinicalDataRedacted: true,
              },
              null,
              2
            )}
          </pre>
        )}
      </Modal>
    </div>
  );
};

export const AdminUsersPage: React.FC = () => {
  const { adminUsers, verifyDoctor, toggleUserStatus } = useAppData();

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E8E8] pb-5">
        <span className="editorial-kicker">Account Directory</span>
        <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
          User & Verification Management
        </h2>
        <p className="mt-1 text-sm text-[#666666]">
          Manage account status and clinician onboarding without access to personal medical records.
        </p>
      </div>

      <div className="med-card rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E5E8E8] text-[#666666] uppercase tracking-wider">
            <tr>
              <th className="pb-3 pr-4">Name</th>
              <th className="pb-3 pr-4">Email</th>
              <th className="pb-3 pr-4">Role</th>
              <th className="pb-3 pr-4">Status</th>
              <th className="pb-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E8E8]">
            {adminUsers.map((u) => (
              <tr key={u.id} className="hover:bg-[#FFFFFF]">
                <td className="py-3 pr-4 font-semibold text-[#171717]">{u.fullName}</td>
                <td className="py-3 pr-4 text-[#666666]">{u.email}</td>
                <td className="py-3 pr-4 font-semibold text-[#07858A]">{u.role}</td>
                <td className="py-3 pr-4">
                  <StatusBadge
                    label={u.status}
                    variant={
                      u.status === 'ACTIVE'
                        ? 'success'
                        : u.status === 'PENDING_VERIFICATION'
                        ? 'warning'
                        : 'danger'
                    }
                  />
                </td>
                <td className="py-3 flex gap-2">
                  {u.role === 'DOCTOR' && !u.doctorVerified && (
                    <button
                      type="button"
                      onClick={() => verifyDoctor(u.id, 'APPROVED')}
                      className="rounded-full bg-[#07858A] px-3 py-1 text-[11px] font-semibold text-white"
                    >
                      Verify
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleUserStatus(u.id)}
                    className="rounded-full border border-[#D1D5DB] px-3 py-1 text-[11px] font-semibold text-[#666666] hover:text-[#171717]"
                  >
                    {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
