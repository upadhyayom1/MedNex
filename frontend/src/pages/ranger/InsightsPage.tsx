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
  { name: 'Taken', value: 25, color: '#1F6E4A' },
  { name: 'Missed', value: 2, color: '#B33A3A' },
  { name: 'Skipped', value: 1, color: '#9EB0A6' },
];

export const InsightsPage: React.FC = () => {
  const [range, setRange] = useState<'7D' | '30D' | '90D'>('7D');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <span className="editorial-kicker">Health Trends & Reports</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#16302B]">
            Health Insights & Analytics
          </h2>
          <p className="mt-1 text-sm text-[#415953]">
            Adherence summaries, self-reported symptom frequencies, and routine recommendations.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#E5E0D5] bg-white p-1 self-start sm:self-auto">
          {(['7D', '30D', '90D'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                range === r ? 'bg-[#0E7C7B] text-white' : 'text-[#415953]'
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
        <StatCard label="Prediction Trend" value="Low → Mod" subtext="Evening window watch" icon={Sparkles} accent="blue" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 med-card rounded-2xl p-5 sm:p-6">
          <h3 className="font-serif-editorial text-xl font-semibold text-[#16302B]">
            Adherence Rate ({range})
          </h3>
          <p className="text-xs text-[#415953] mb-4">
            Denominator excludes upcoming or unresolved doses.
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={WEEKLY_ADHERENCE_CHART}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                <XAxis dataKey="day" stroke="#6A7F79" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#6A7F79" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E0D5',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Line type="monotone" dataKey="adherence" name="Adherence %" stroke="#0E7C7B" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="med-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-serif-editorial text-xl font-semibold text-[#16302B]">
              Dose Completion Mix
            </h3>
            <p className="text-xs text-[#415953]">28 scheduled occurrences</p>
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
          <div className="flex justify-around text-xs font-semibold">
            {DOSE_BREAKDOWN.map((d) => (
              <div key={d.name} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                <span className="text-[#415953]">
                  {d.name}: {d.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="med-card rounded-2xl p-5 sm:p-6">
          <h3 className="font-serif-editorial text-xl font-semibold text-[#16302B]">
            Self-Reported Symptom Severity
          </h3>
          <p className="text-xs text-[#415953] mb-4">
            Days with no logged symptom indicate no record was entered, not clinical proof of good health.
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={SYMPTOM_TREND_CHART}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                <XAxis dataKey="date" stroke="#6A7F79" fontSize={11} />
                <YAxis stroke="#6A7F79" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E0D5',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="severity" name="Severity (1-10)" fill="#9A6314" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="editorial-band rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#0E7C7B]" />
            <h3 className="font-serif-editorial text-xl font-semibold text-[#16302B]">
              Routine Suggestions
            </h3>
          </div>
          <ul className="space-y-3 text-xs text-[#415953] leading-relaxed">
            <li className="rounded-xl border border-[#E5E0D5] bg-white p-3.5">
              <strong className="text-[#16302B]">Stabilize Evening Timing: </strong>
              Missed doses occur most often after 9:00 PM. A 15-minute lead alert can help keep
              Chrono-Mag 400 consistent.
            </li>
            <li className="rounded-xl border border-[#E5E0D5] bg-white p-3.5">
              <strong className="text-[#16302B]">Keep Morning Anchors: </strong>
              Morphin-D3 Complex reaches 96% adherence when paired with breakfast.
            </li>
            <li className="rounded-xl border border-[#E5E0D5] bg-white p-3.5">
              <strong className="text-[#16302B]">Share Before Your Visit: </strong>
              Review your Care Grants in Settings before tomorrow’s consultation with Dr. Billy Cranston.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
