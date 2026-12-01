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
import { dashboardService, insightsService } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { useQuery } from '@tanstack/react-query';
import { StatCard } from '@/components/common/StatCard';

export const InsightsPage: React.FC = () => {
  const [range, setRange] = useState<'7D' | '30D' | '90D'>('7D');
  const { user } = useAuth();
  const { predictions } = useAppData();
  const days = parseInt(range, 10);
  const { data: adherence } = useQuery({ queryKey: ['health', user?.id, 'adherence', days], queryFn: () => dashboardService.getAdherence(days) });
  const { data: symptomTrends } = useQuery({ queryKey: ['health', user?.id, 'symptoms', days], queryFn: () => dashboardService.getSymptomTrends(days) });
  const { data: tips = [] } = useQuery({ queryKey: ['health', user?.id, 'tips'], queryFn: insightsService.getRoutineTips });
  const summary = adherence?.summary;
  const taken = summary?.takenCount ?? 0;
  const missed = summary?.missedCount ?? 0;
  const skipped = summary?.skippedCount ?? 0;
  const total = taken + missed + skipped;
  const breakdown = [
    { name: 'Taken', value: taken, color: '#15803D' },
    { name: 'Missed', value: missed, color: '#B91C1C' },
    { name: 'Skipped', value: skipped, color: '#9EB0A6' },
  ];
  const risk = ['HIGH', 'MODERATE', 'LOW'].find((band) => predictions.some((prediction) => prediction.riskLevel === band));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E8E8] pb-5">
        <div>
          <span className="editorial-kicker">Health Trends & Reports</span>
          <h2 className="mt-1 font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#171717]">
            Health Insights & Analytics
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            Adherence summaries, self-reported symptom frequencies, and routine recommendations.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#E5E8E8] bg-white p-1 self-start sm:self-auto">
          {(['7D', '30D', '90D'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                range === r ? 'bg-[#07858A] text-white' : 'text-[#666666]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Adherence" value={summary?.adherencePct == null ? '—' : `${summary.adherencePct}%`} subtext={`Last ${days} days`} icon={TrendingUp} accent="success" />
        <StatCard label="Completed Doses" value={`${taken} / ${total}`} subtext={`${skipped} skipped`} icon={TrendingUp} accent="cyan" />
        <StatCard label="Avg Symptom Severity" value={symptomTrends?.average == null ? '—' : `${symptomTrends.average.toFixed(1)} / 10`} subtext="Self-reported only" icon={Info} accent="warning" />
        <StatCard label="Upcoming Prediction" value={risk ?? '—'} subtext="Highest upcoming risk"  icon={Sparkles} accent="blue" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 med-card rounded-2xl p-5 sm:p-6">
          <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
            Adherence Rate ({range})
          </h3>
          <p className="text-xs text-[#666666] mb-4">
            Denominator excludes upcoming or unresolved doses.
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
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
                  }}
                />
                <Line type="monotone" dataKey="adherence" name="Adherence %" stroke="#07858A" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="med-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
              Dose Completion Mix
            </h3>
            <p className="text-xs text-[#666666]">{total} resolved occurrences</p>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={breakdown}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={74}
                  paddingAngle={4}
                >
                  {breakdown.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-around text-xs font-semibold">
            {breakdown.map((d) => (
              <div key={d.name} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                <span className="text-[#666666]">
                  {d.name}: {d.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="med-card rounded-2xl p-5 sm:p-6">
          <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
            Self-Reported Symptom Severity
          </h3>
          <p className="text-xs text-[#666666] mb-4">
            Days with no logged symptom indicate no record was entered, not clinical proof of good health.
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={symptomTrends?.series ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E8E8" />
                <XAxis dataKey="date" stroke="#666666" fontSize={11} />
                <YAxis stroke="#666666" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E8E8',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="severity" name="Severity (1-10)" fill="#B45309" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="editorial-band rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#07858A]" />
            <h3 className="font-serif-editorial text-xl font-semibold text-[#171717]">
              Routine Suggestions
            </h3>
          </div>
          <ul className="space-y-3 text-xs text-[#666666] leading-relaxed">
            {(tips.length ? tips : ['Routine suggestions will appear when available.']).slice(0, 3).map((tip) => (
              <li key={tip} className="rounded-xl border border-[#E5E8E8] bg-white p-3.5">{tip}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
