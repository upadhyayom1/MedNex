import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  Clock,
  HeartPulse,
  Pill,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { StatCard } from '@/components/common/StatCard';
import { doseStatusBadgeProps, StatusBadge } from '@/components/common/StatusBadge';
import { WellnessGauge } from '@/components/dashboard/WellnessGauge';
import { OrbitalBiometricCard } from '@/components/dashboard/OrbitalBiometricCard';
import { SYMPTOM_TREND_CHART, WEEKLY_ADHERENCE_CHART } from '@/store/demoStore';
import { formatInTimezone, formatTimeOnly } from '@/utils/date';
import { format } from 'date-fns';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { doses, predictions, symptoms, appointments, updateDoseStatus } = useAppData();
  const navigate = useNavigate();

  const todayDoses = useMemo(() => doses.slice(0, 4), [doses]);
  const takenCount = useMemo(
    () => doses.filter((d) => d.status === 'TAKEN').length,
    [doses]
  );
  const missedCount = useMemo(
    () => doses.filter((d) => d.status === 'MISSED').length,
    [doses]
  );
  const adherencePct = useMemo(() => {
    const resolved = doses.filter((d) => d.status === 'TAKEN' || d.status === 'MISSED');
    if (!resolved.length) return 100;
    return Math.round((takenCount / resolved.length) * 100);
  }, [doses, takenCount]);

  const highRiskPred = predictions.find((p) => p.riskLevel === 'HIGH') || predictions[0];
  const upcomingAppointments = appointments.filter(
    (a) => a.status === 'CONFIRMED' || a.status === 'PENDING'
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="med-card-accent rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-2 py-0.5 font-mono text-xs text-[#00D4FF]">
                {user?.rangerId || 'RGR-01-RED'}
              </span>
              <span className="text-xs text-[#94A3B8]">
                {format(new Date(), 'EEEE, MMMM d, yyyy')} • {user?.timezone}
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
              Welcome back, Ranger {user?.fullName.split(' ')[0]}!
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Morphin Grid telemetry synchronized. Review today’s Power Capsules and readiness metrics.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Overall Health Status</p>
              <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-[#4ADE80]">
                <ShieldCheck className="h-4 w-4" />
                <span>{user?.healthStatus === 'OPTIMAL' ? 'Optimal Readiness' : user?.healthStatus}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Top Statistics Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          label="Today's Capsules"
          value={todayDoses.length}
          subtext="Scheduled today"
          icon={Pill}
          accent="cyan"
        />
        <StatCard
          label="Capsules Taken"
          value={takenCount}
          subtext="Logged on time"
          icon={Check}
          accent="success"
        />
        <StatCard
          label="Missed Doses"
          value={missedCount}
          subtext="Last 24h window"
          icon={AlertTriangle}
          accent={missedCount > 0 ? 'danger' : 'success'}
        />
        <StatCard
          label="Adherence Rate"
          value={`${adherencePct}%`}
          subtext="Excludes upcoming"
          icon={TrendingUp}
          accent="blue"
        />
        <StatCard
          label="Wellness Score"
          value="88 / 100"
          subtext="Strong alignment"
          icon={Activity}
          accent="cyan"
        />
      </section>

      {/* Main Grid: Schedule + Wellness Score */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 1. Today's Power Capsule Schedule */}
        <section className="lg:col-span-2 med-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                Today’s Power Capsule Schedule
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Mark doses as taken or snooze upcoming reminders
              </p>
            </div>
            <Link
              to="/doses"
              className="text-xs font-medium text-[#00D4FF] hover:underline"
            >
              Full Tracker →
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {todayDoses.map((dose) => {
              const badge = doseStatusBadgeProps(dose.status);
              const isActionable = dose.status === 'UPCOMING' || dose.status === 'OVERDUE' || dose.status === 'SNOOZED';
              return (
                <div
                  key={dose.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B1220]/70 p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#00D4FF]/10 border border-[#00D4FF]/25 text-[#00D4FF]">
                      <Pill className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm text-[#F8FAFC]">
                          {dose.capsuleName}
                        </span>
                        <span className="text-xs font-mono text-[#94A3B8]">{dose.strength}</span>
                        <StatusBadge {...badge} />
                      </div>
                      <p className="mt-1 text-xs text-[#94A3B8]">
                        {dose.dosage} • Scheduled {formatTimeOnly(dose.scheduledAt)}
                        {dose.takenAt ? ` • Taken ${formatTimeOnly(dose.takenAt)}` : ''}
                      </p>
                    </div>
                  </div>

                  {isActionable && (
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'snooze')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                      >
                        <Clock className="h-3.5 w-3.5" /> Snooze
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDoseStatus(dose.id, 'take')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#22C55E]/20 border border-[#22C55E]/40 px-3 py-1.5 text-xs font-semibold text-[#4ADE80] hover:bg-[#22C55E]/30"
                      >
                        <Check className="h-3.5 w-3.5" /> Mark Taken
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. Orbital Biometric Silhouette + Wellness Score */}
        <div className="space-y-6">
          <OrbitalBiometricCard adherencePct={adherencePct} />
          <WellnessGauge
            score={88}
            status="Optimal"
            components={[
              { label: 'Capsule Adherence', value: 91 },
              { label: 'Schedule Consistency', value: 86 },
              { label: 'Symptom Stability', value: 87 },
            ]}
          />
        </div>
      </div>

      {/* 3. Adherence Analytics & 4. Missed Dose Prediction */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 med-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                Adherence Analytics (Last 7 Days)
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Weekly adherence % line trend and daily taken vs. missed dose counts
              </p>
            </div>
            <Link to="/insights" className="text-xs font-medium text-[#00D4FF] hover:underline">
              Deep Analytics →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-56 rounded-xl border border-slate-800 bg-[#0B1220]/60 p-3">
              <p className="mb-2 text-xs font-medium text-[#94A3B8]">Adherence % Trend</p>
              <ResponsiveContainer width="100%" height="85%">
                <LineChart data={WEEKLY_ADHERENCE_CHART}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="day" stroke="#64748B" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#151F30',
                      border: '1px solid rgba(0,212,255,0.3)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="adherence"
                    stroke="#00D4FF"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#00D4FF' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="h-56 rounded-xl border border-slate-800 bg-[#0B1220]/60 p-3">
              <p className="mb-2 text-xs font-medium text-[#94A3B8]">Taken vs. Missed Doses</p>
              <ResponsiveContainer width="100%" height="85%">
                <BarChart data={WEEKLY_ADHERENCE_CHART}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="day" stroke="#64748B" fontSize={11} />
                  <YAxis stroke="#64748B" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#151F30',
                      border: '1px solid rgba(0,212,255,0.3)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="taken" name="Taken" fill="#22C55E" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="missed" name="Missed" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* 4. Missed Dose Prediction */}
        <section className="med-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                Missed Dose Prediction
              </h3>
              <StatusBadge
                label={highRiskPred.riskLevel === 'HIGH' ? 'High Risk' : 'Low Risk'}
                variant={highRiskPred.riskLevel === 'HIGH' ? 'warning' : 'success'}
                icon={highRiskPred.riskLevel === 'HIGH' ? 'warning' : 'check'}
              />
            </div>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Advisory model • {highRiskPred.modelVersion}
            </p>

            <div className="mt-4 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#F8FAFC]">
                  {highRiskPred.capsuleName}
                </span>
                {highRiskPred.riskProbability !== undefined && (
                  <span className="font-mono text-xs font-bold text-[#FBBF24]">
                    {Math.round(highRiskPred.riskProbability * 100)}% risk
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Window: {formatTimeOnly(highRiskPred.scheduledTime)}
              </p>
            </div>

            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                Contributing Factors
              </p>
              <ul className="mt-2 space-y-1.5 text-xs text-[#F8FAFC]">
                {highRiskPred.factors.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-[#F59E0B] shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-800 bg-[#0B1220] p-3 text-xs text-[#94A3B8]">
            <span className="font-semibold text-[#00D4FF]">Suggestion: </span>
            {highRiskPred.recommendation}
          </div>
        </section>
      </div>

      {/* 5. Symptom Overview, 6. Upcoming Appointments, 7. AI Health Insights, 8. Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 5. Symptom Overview */}
        <section className="med-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                Symptom Overview
              </h3>
              <p className="text-[11px] text-[#94A3B8]">Self-reported severity (1–10)</p>
            </div>
            <Link to="/symptoms" className="text-xs text-[#00D4FF] hover:underline">
              Check Symptoms →
            </Link>
          </div>

          <div className="h-32 mb-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={SYMPTOM_TREND_CHART}>
                <XAxis dataKey="date" stroke="#64748B" fontSize={10} />
                <YAxis domain={[0, 10]} stroke="#64748B" fontSize={10} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151F30',
                    border: '1px solid rgba(0,212,255,0.3)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Line type="monotone" dataKey="severity" stroke="#F59E0B" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2">
            {symptoms.slice(0, 2).map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B1220]/70 px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-medium text-[#F8FAFC]">{s.name}</p>
                  <p className="text-[#94A3B8]">{s.category} • {s.duration}</p>
                </div>
                <span className="font-mono font-semibold text-[#FBBF24]">{s.severity}/10</span>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Upcoming Appointments */}
        <section className="med-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Upcoming Appointments
            </h3>
            <Link to="/appointments" className="text-xs text-[#00D4FF] hover:underline">
              Manage →
            </Link>
          </div>
          <div className="space-y-3">
            {upcomingAppointments.slice(0, 2).map((apt) => (
              <div
                key={apt.id}
                className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#F8FAFC]">{apt.doctorName}</p>
                  <StatusBadge
                    label={apt.status}
                    variant={apt.status === 'CONFIRMED' ? 'success' : 'warning'}
                  />
                </div>
                <p className="text-xs text-[#94A3B8]">{apt.specialization}</p>
                <p className="text-xs font-mono text-[#00D4FF]">
                  {formatInTimezone(apt.dateTime)} • {apt.mode}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 7. AI Health Insights + 8. Quick Actions */}
        <section className="med-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#00D4FF]" />
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                AI Health Insights
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
              Your morning capsule adherence is 96%, while evening doses dip slightly after 9:00 PM.
              Adding a 15-minute lead notification can stabilize your weekly routine.
            </p>
          </div>

          <div>
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Quick Actions
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('/capsules?new=1')}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#00D4FF]/50"
              >
                <Plus className="h-3.5 w-3.5 text-[#00D4FF]" /> Add Capsule
              </button>
              <button
                type="button"
                onClick={() => navigate('/symptoms')}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#00D4FF]/50"
              >
                <HeartPulse className="h-3.5 w-3.5 text-[#F59E0B]" /> Log Symptom
              </button>
              <button
                type="button"
                onClick={() => navigate('/appointments?new=1')}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#00D4FF]/50"
              >
                <CalendarClock className="h-3.5 w-3.5 text-[#3478F6]" /> Book Visit
              </button>
              <button
                type="button"
                onClick={() => navigate('/assistant')}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#00D4FF]/50"
              >
                <Bot className="h-3.5 w-3.5 text-[#22C55E]" /> Ask AI
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
