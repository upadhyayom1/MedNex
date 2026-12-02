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
import { dashboardService, insightsService } from '@/services/api';
import { useQuery } from '@tanstack/react-query';
import { formatInTimezone, formatTimeOnly } from '@/utils/date';
import { format } from 'date-fns';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { todayDoses: doses, predictions, symptoms, appointments, updateDoseStatus } = useAppData();
  const navigate = useNavigate();
  const { data: wellness } = useQuery({ queryKey: ['health', user?.id, 'wellness'], queryFn: dashboardService.getTodaySummary });
  const { data: adherence } = useQuery({ queryKey: ['health', user?.id, 'adherence', 7], queryFn: () => dashboardService.getAdherence(7) });
  const { data: symptomTrends } = useQuery({ queryKey: ['health', user?.id, 'symptoms', 7], queryFn: () => dashboardService.getSymptomTrends(7) });
  const { data: tips } = useQuery({ queryKey: ['health', user?.id, 'tips'], queryFn: insightsService.getRoutineTips });

  const todayDoses = useMemo(() => doses.slice(0, 4), [doses]);
  const takenCount = useMemo(() => doses.filter((d) => d.status === 'TAKEN').length, [doses]);
  const missedCount = useMemo(() => doses.filter((d) => d.status === 'MISSED').length, [doses]);
  const adherencePct = useMemo(() => {
    const resolved = doses.filter((d) => d.status === 'TAKEN' || d.status === 'MISSED');
    if (!resolved.length) return null;
    return Math.round((takenCount / resolved.length) * 100);
  }, [doses, takenCount]);

  const highRiskPred = predictions.find((p) => p.riskLevel === 'HIGH') || predictions[0];
  const upcomingAppointments = appointments.filter(
    (a) => (a.status === 'CONFIRMED' || a.status === 'PENDING') && Date.parse(a.dateTime) > Date.now()
  );

  return (
    <div className="space-y-8">
      {/* Editorial Hero Briefing */}
      <section className="rounded-2xl border border-[#E5E8E8] bg-[#FFFFFF] p-6 sm:p-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="editorial-kicker">Daily Health Briefing</span>
              <span className="text-xs text-[#666666]">
                {format(new Date(), 'EEEE, MMMM d, yyyy')} • {user?.timezone}
              </span>
            </div>
            <h2 className="font-serif-editorial text-2xl sm:text-4xl font-semibold text-[#171717] leading-tight">
              Welcome back, {user?.fullName.split(' ')[0]}
            </h2>
            <p className="text-sm sm:text-base text-[#666666] leading-relaxed">
              Here is a calm summary of today’s Power Capsules, your weekly adherence habits, and
              upcoming clinician check-ins.
            </p>
          </div>

          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <div className="rounded-2xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#15803D]">
                Current Status • {user?.rangerId}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-[#171717]">
                <ShieldCheck className="h-4 w-4 text-[#15803D]" />
                <span>{wellness?.score == null ? 'Insufficient data' : 'Routine score available'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Top Metrics Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label="Today's Capsules" value={doses.length} subtext="Scheduled today" icon={Pill} accent="cyan" />
        <StatCard label="Capsules Taken" value={takenCount} subtext="Logged on time" icon={Check} accent="success" />
        <StatCard
          label="Missed Doses"
          value={missedCount}
          subtext="Last 24h window"
          icon={AlertTriangle}
          accent={missedCount > 0 ? 'danger' : 'success'}
        />
        <StatCard label="Adherence Rate" value={adherencePct == null ? '—' : `${adherencePct}%`} subtext="Excludes upcoming" icon={TrendingUp} accent="blue" />
        <StatCard label="Wellness Score" value={wellness?.score == null ? '—' : `${wellness.score} / 100`} subtext={wellness?.score == null ? 'Insufficient data' : 'Today’s routine score'} icon={Activity} accent="cyan" />
      </section>

      {/* Editorial Asymmetric Two-Column Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Main Editorial Column (8 cols) */}
        <div className="lg:col-span-8 space-y-7">
          {/* Today's Power Capsule Schedule */}
          <section className="med-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-[#E5E8E8] pb-4">
              <div>
                <span className="editorial-kicker">Today’s Routine</span>
                <h3 className="mt-0.5 font-serif-editorial text-xl font-semibold text-[#171717]">
                  Power Capsule Schedule
                </h3>
              </div>
              <Link to="/doses" className="text-xs font-semibold text-[#07858A] hover:underline">
                Open Dose Tracker →
              </Link>
            </div>

            <div className="mt-4 divide-y divide-[#E5E8E8]">
              {todayDoses.map((dose) => {
                const badge = doseStatusBadgeProps(dose.status);
                const isActionable =
                  dose.status === 'UPCOMING' ||
                  dose.status === 'OVERDUE' ||
                  dose.status === 'SNOOZED';
                return (
                  <div
                    key={dose.id}
                    className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E4F1F3] border border-[#B6DCE0] text-[#07858A]">
                        <Pill className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[#171717]">
                            {dose.capsuleName}
                          </span>
                          <span className="text-xs text-[#666666]">{dose.strength}</span>
                          <StatusBadge {...badge} />
                        </div>
                        <p className="mt-0.5 text-xs text-[#666666]">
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
                          className="inline-flex items-center gap-1 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#666666] hover:border-[#07858A] hover:text-[#171717]"
                        >
                          <Clock className="h-3.5 w-3.5" /> Snooze
                        </button>
                        <button
                          type="button"
                          onClick={() => updateDoseStatus(dose.id, 'take')}
                          className="inline-flex items-center gap-1 rounded-full bg-[#07858A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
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

          {/* Everyday Health Topics */}

          {/* Adherence Charts */}
          <section className="med-card rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-[#E5E8E8] pb-4">
              <div>
                <span className="editorial-kicker">7-Day Habit Review</span>
                <h3 className="mt-0.5 font-serif-editorial text-xl font-semibold text-[#171717]">
                  Medication Adherence Trends
                </h3>
                <p className="text-xs text-[#666666]">
                  Percentage of finalized doses taken on schedule (upcoming doses excluded).
                </p>
              </div>
              <Link to="/insights" className="text-xs font-semibold text-[#07858A] hover:underline">
                Full Insights →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="h-56 rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-3">
                <p className="mb-2 text-xs font-semibold text-[#666666]">Daily Adherence (%)</p>
                <ResponsiveContainer width="100%" height="85%">
                  <LineChart data={adherence?.series ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E8E8" />
                    <XAxis dataKey="day" stroke="#666666" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#666666" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E5E8E8',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#171717',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="adherence"
                      name="Adherence %"
                      stroke="#07858A"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#07858A' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="h-56 rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-3">
                <p className="mb-2 text-xs font-semibold text-[#666666]">Taken vs. Missed Doses</p>
                <ResponsiveContainer width="100%" height="85%">
                  <BarChart data={adherence?.series ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E8E8" />
                    <XAxis dataKey="day" stroke="#666666" fontSize={11} />
                    <YAxis stroke="#666666" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E5E8E8',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#171717',
                      }}
                    />
                    <Bar dataKey="taken" name="Taken" fill="#15803D" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="missed" name="Missed" fill="#B91C1C" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Self-Reported Symptom Overview */}
          <section className="med-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4 border-b border-[#E5E8E8] pb-3">
              <div>
                <span className="editorial-kicker">Self-Reported Log</span>
                <h3 className="mt-0.5 font-serif-editorial text-xl font-semibold text-[#171717]">
                  Recent Symptoms & Severity
                </h3>
              </div>
              <Link to="/symptoms" className="text-xs font-semibold text-[#07858A] hover:underline">
                Open Symptom Checker →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
              <div className="h-40 rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={symptomTrends?.series ?? []}>
                    <XAxis dataKey="date" stroke="#666666" fontSize={10} />
                    <YAxis domain={[0, 10]} stroke="#666666" fontSize={10} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E5E8E8',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Line type="monotone" dataKey="severity" name="Severity" stroke="#B45309" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5">
                {symptoms.slice(0, 2).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#171717]">{s.name}</p>
                      <p className="text-[#666666]">
                        {s.category} • {s.duration}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 font-semibold text-[#B45309]">
                      {s.severity}/10
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Right Editorial Rail (4 cols) */}
        <aside className="lg:col-span-4 space-y-6">
          <WellnessGauge
            score={wellness?.score ?? null}
            status={wellness?.score == null ? 'Insufficient data' : 'Routine indicator'}
            components={wellness?.components ?? []}
          />

          {/* Advisory Missed-Dose Watch */}
          {highRiskPred && (
            <section className="med-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="editorial-kicker">Advisory Reminder Watch</span>
                  <h3 className="mt-0.5 font-serif-editorial text-lg font-semibold text-[#171717]">
                    Upcoming Window Risk
                  </h3>
                </div>
                <StatusBadge
                  label={highRiskPred.riskLevel === 'INSUFFICIENT_DATA' ? 'Insufficient data' : `${highRiskPred.riskLevel.toLowerCase()} risk`}
                  variant={highRiskPred.riskLevel === 'HIGH' ? 'warning' : 'success'}
                  icon={highRiskPred.riskLevel === 'HIGH' ? 'warning' : 'check'}
                />
              </div>

              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#171717]">
                    {highRiskPred.capsuleName}
                  </span>
                  {highRiskPred.riskProbability !== undefined && (
                    <span className="text-xs font-bold text-[#B45309]">
                      {Math.round(highRiskPred.riskProbability * 100)}% likelihood
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#666666]">
                  Scheduled {formatTimeOnly(highRiskPred.scheduledTime)}
                </p>
              </div>

              <ul className="space-y-1.5 text-xs text-[#666666]">
                {highRiskPred.factors.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#B45309] shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <div className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-3 text-xs text-[#666666]">
                <strong className="text-[#07858A]">Practical tip: </strong>
                {highRiskPred.recommendation}
              </div>
            </section>
          )}

          {/* Upcoming Appointments */}
          <section className="med-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-editorial text-lg font-semibold text-[#171717]">
                Upcoming Visits
              </h3>
              <Link to="/appointments" className="text-xs font-semibold text-[#07858A] hover:underline">
                Manage →
              </Link>
            </div>
            {upcomingAppointments.slice(0, 2).map((apt) => (
              <div
                key={apt.id}
                className="rounded-xl border border-[#E5E8E8] bg-[#FFFFFF] p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#171717]">{apt.doctorName}</p>
                  <StatusBadge
                    label={apt.status}
                    variant={apt.status === 'CONFIRMED' ? 'success' : 'warning'}
                  />
                </div>
                <p className="text-xs text-[#666666]">{apt.specialization}</p>
                <p className="text-xs font-semibold text-[#07858A]">
                  {formatInTimezone(apt.dateTime)} • {apt.mode}
                </p>
              </div>
            ))}
          </section>

          {/* Quick Actions & Assistant Summary */}
          <section className="editorial-band rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#07858A]" />
              <h3 className="font-serif-editorial text-lg font-semibold text-[#171717]">
                Quick Health Tools
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[#666666]">
              {tips?.[0] ?? 'Routine suggestions will appear when available.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('/capsules?new=1')}
                className="flex items-center gap-1.5 rounded-xl border border-[#E5E8E8] bg-white px-3 py-2 text-xs font-semibold text-[#171717] hover:border-[#07858A]"
              >
                <Plus className="h-3.5 w-3.5 text-[#07858A]" /> Add Capsule
              </button>
              <button
                type="button"
                onClick={() => navigate('/symptoms')}
                className="flex items-center gap-1.5 rounded-xl border border-[#E5E8E8] bg-white px-3 py-2 text-xs font-semibold text-[#171717] hover:border-[#07858A]"
              >
                <HeartPulse className="h-3.5 w-3.5 text-[#B45309]" /> Log Symptom
              </button>
              <button
                type="button"
                onClick={() => navigate('/appointments?new=1')}
                className="flex items-center gap-1.5 rounded-xl border border-[#E5E8E8] bg-white px-3 py-2 text-xs font-semibold text-[#171717] hover:border-[#07858A]"
              >
                <CalendarClock className="h-3.5 w-3.5 text-[#07858A]" /> Book Visit
              </button>
              <button
                type="button"
                onClick={() => navigate('/assistant')}
                className="flex items-center gap-1.5 rounded-xl border border-[#E5E8E8] bg-white px-3 py-2 text-xs font-semibold text-[#171717] hover:border-[#07858A]"
              >
                <Bot className="h-3.5 w-3.5 text-[#15803D]" /> Ask Assistant
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
