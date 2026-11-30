import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  FileCheck2,
  ServerCog,
  ShieldAlert,
  Users,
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
  const pendingDoctors = adminUsers.filter((u) => u.role === 'DOCTOR' && !u.doctorVerified);
  const failedNotifications = systemJobs.reduce((acc, j) => acc + j.failedCount, 0);

  return (
    <div className="space-y-6">
      <section className="med-card-accent rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
            Health Admin Operations Console
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Operational telemetry, doctor verification, and queue health. Private clinical notes and
            patient records are strictly excluded.
          </p>
        </div>
        <StatusBadge label="Operational Only" variant="cyan" />
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Registered Users" value={adminUsers.length} subtext={`${totalRangers} Rangers`} icon={Users} accent="cyan" />
        <StatCard label="Verified Doctors" value={verifiedDoctors} subtext={`${pendingDoctors.length} pending`} icon={FileCheck2} accent="success" />
        <StatCard label="System Health" value="99.2%" subtext="4 active BullMQ queues" icon={Activity} accent="blue" />
        <StatCard label="Failed Jobs / Syncs" value={failedNotifications} subtext="Last 24h window" icon={ServerCog} accent={failedNotifications > 5 ? 'danger' : 'warning'} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Doctor Verifications */}
        <section className="med-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
            Pending Doctor Verifications
          </h3>
          {pendingDoctors.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">All doctor accounts are verified.</p>
          ) : (
            pendingDoctors.map((doc) => (
              <div
                key={doc.id}
                className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#F8FAFC]">{doc.fullName}</p>
                  <p className="text-xs text-[#94A3B8]">
                    {doc.specialization} • {doc.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => verifyDoctor(doc.id)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#22C55E]/20 border border-[#22C55E]/40 px-3 py-1.5 text-xs font-semibold text-[#4ADE80]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                </button>
              </div>
            ))
          )}
        </section>

        {/* Background Jobs */}
        <section className="med-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
            Background Job & Sync Status
          </h3>
          <div className="space-y-2.5">
            {systemJobs.map((job) => (
              <div
                key={job.name}
                className="rounded-xl border border-slate-800 bg-[#0B1220]/70 px-4 py-3 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-mono font-semibold text-[#F8FAFC]">{job.name}</p>
                  <p className="text-[#94A3B8]">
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

      {/* Restricted Audit Logs */}
      <section className="med-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert className="h-4 w-4 text-[#00D4FF]" />
          <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
            Restricted Audit Metadata
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-[#94A3B8] uppercase">
              <tr>
                <th className="pb-2.5 pr-4">Actor Role</th>
                <th className="pb-2.5 pr-4">Action</th>
                <th className="pb-2.5 pr-4">Target</th>
                <th className="pb-2.5 pr-4">Timestamp</th>
                <th className="pb-2.5">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-4 font-mono text-[#A6C965]">{log.actorRole}</td>
                  <td className="py-2.5 pr-4 font-mono text-[#F2F4EF]">{log.action}</td>
                  <td className="py-2.5 pr-4 text-[#9CA396]">{log.targetType}</td>
                  <td className="py-2.5 pr-4 font-mono text-[#9CA396]">
                    {formatInTimezone(log.timestamp)}
                  </td>
                  <td className="py-2.5 flex items-center gap-2">
                    <StatusBadge
                      label={log.status}
                      variant={log.status === 'SUCCESS' ? 'success' : 'danger'}
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedAudit(log)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-0.5 text-[11px] text-[#9CA396] hover:text-[#F2F4EF]"
                    >
                      <Eye className="h-3 w-3" /> JSON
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
        title="Forensic Audit Payload"
        subtitle="Operational metadata only — clinical payloads are redacted."
      >
        {selectedAudit && (
          <pre className="rounded-xl border border-white/10 bg-[#0B0D0A] p-4 font-mono text-xs text-[#A6C965] overflow-x-auto">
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
      <div>
        <h2 className="font-display text-xl font-bold text-[#F8FAFC]">User Management</h2>
        <p className="text-sm text-[#94A3B8]">
          Manage account status and clinician verification without accessing clinical records.
        </p>
      </div>

      <div className="med-card rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-[#94A3B8] uppercase">
            <tr>
              <th className="pb-3 pr-4">Name</th>
              <th className="pb-3 pr-4">Email</th>
              <th className="pb-3 pr-4">Role</th>
              <th className="pb-3 pr-4">Status</th>
              <th className="pb-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {adminUsers.map((u) => (
              <tr key={u.id}>
                <td className="py-3 pr-4 font-medium text-[#F8FAFC]">{u.fullName}</td>
                <td className="py-3 pr-4 text-[#94A3B8]">{u.email}</td>
                <td className="py-3 pr-4 font-mono text-[#00D4FF]">{u.role}</td>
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
                      onClick={() => verifyDoctor(u.id)}
                      className="rounded-lg bg-[#22C55E]/20 border border-[#22C55E]/40 px-2.5 py-1 text-[11px] font-semibold text-[#4ADE80]"
                    >
                      Verify
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleUserStatus(u.id)}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-[#94A3B8] hover:text-[#F8FAFC]"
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
