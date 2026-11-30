import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info, Sparkles, TrendingUp } from 'lucide-react';
import { SYMPTOM_TREND_CHART, WEEKLY_ADHERENCE_CHART } from '@/store/demoStore';
import { StatCard } from '@/components/common/StatCard';

const DOSE_BREAKDOWN = [
  { name: 'Taken', value: 25, color: '#22C55E' },
  { name: 'Missed', value: 2, color: '#EF4444' },
  { name: 'Skipped', value: 1, color: '#94A3B8' },
];

export const InsightsPage: React.FC = () => {
  const [range, setRange] = useState<'7D' | '30D' | '90D'>('7D');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
            Health Insights & Analytics
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Adherence telemetry, self-reported symptom trends, and advisory routine recommendations.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#101827] p-1">
          {(['7D', '30D', '90D'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                range === r ? 'bg-[#00D4FF]/15 text-[#00D4FF]' : 'text-[#94A3B8]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Weekly Adherence" value="91%" subtext="+4% vs prior period" icon={TrendingUp} accent="success" />
        <StatCard label="Completed Doses" value="25 / 28" subtext="1 intentionally skipped" icon={TrendingUp} accent="cyan" />
        <StatCard label="Avg Symptom Severity" value="3.8 / 10" subtext="Self-reported only" icon={Info} accent="warning" />
        <StatCard label="Prediction Risk Trend" value="Low → Mod" subtext="Evening window watch" icon={Sparkles} accent="blue" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 med-card rounded-2xl p-5">
          <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
            Adherence % & Completion ({range})
          </h3>
          <p className="text-xs text-[#94A3B8] mb-4">
            Denominator excludes upcoming/unresolved doses.
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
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
                <Line type="monotone" dataKey="adherence" stroke="#00D4FF" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="med-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Dose Completion Breakdown
            </h3>
            <p className="text-xs text-[#94A3B8]">28 scheduled occurrences</p>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={DOSE_BREAKDOWN}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={74}
                  paddingAngle={4}
                >
                  {DOSE_BREAKDOWN.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-around text-xs">
            {DOSE_BREAKDOWN.map((d) => (
              <div key={d.name} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                <span className="text-[#94A3B8]">{d.name}: {d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="med-card rounded-2xl p-5">
          <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
            Self-Reported Symptom Frequency & Severity
          </h3>
          <p className="text-xs text-[#94A3B8] mb-4">
            Note: Days with zero logged symptoms indicate no entry recorded, not a clinical guarantee of health.
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={SYMPTOM_TREND_CHART}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151F30',
                    border: '1px solid rgba(0,212,255,0.3)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="severity" name="Severity (1-10)" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="med-card-accent rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#00D4FF]" />
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              AI-Generated Wellness Recommendations
            </h3>
          </div>
          <ul className="space-y-3 text-xs text-[#94A3B8] leading-relaxed">
            <li className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-3">
              <span className="font-semibold text-[#F8FAFC]">Stabilize Evening Window: </span>
              Your missed doses occur primarily after 9:00 PM. Setting a 15-minute pre-dose alert can help keep Chrono-Mag 400 consistent.
            </li>
            <li className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-3">
              <span className="font-semibold text-[#F8FAFC]">Morning Momentum: </span>
              Morphin-D3 Complex has 96% adherence when paired with breakfast. Keep this anchor habit.
            </li>
            <li className="rounded-xl border border-slate-800 bg-[#0B1220]/70 p-3">
              <span className="font-semibold text-[#F8FAFC]">Clinician Review: </span>
              Share your 30-day summary with Dr. Billy Cranston during tomorrow’s Telehealth check-in.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
