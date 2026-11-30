import React, { useState } from 'react';
import { Activity, HeartPulse, Leaf, Moon, Sparkles } from 'lucide-react';

type NodeKey = 'sleep' | 'recovery' | 'activity' | 'stress' | 'adherence';

const NODES: Record<
  NodeKey,
  {
    label: string;
    val: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    posClass: string;
  }
> = {
  sleep: {
    label: 'SLEEP',
    val: '7h 42m',
    desc: 'Deep sleep improved by +18m over baseline.',
    icon: Moon,
    posClass: 'top-12 left-4 sm:left-6',
  },
  recovery: {
    label: 'RECOVERY',
    val: '82%',
    desc: 'Your body is responding well to improved sleep quality.',
    icon: HeartPulse,
    posClass: 'top-10 right-4 sm:right-6',
  },
  activity: {
    label: 'ACTIVITY',
    val: '74%',
    desc: 'Consistent moderate movement logged today.',
    icon: Activity,
    posClass: 'bottom-16 left-4 sm:left-6',
  },
  stress: {
    label: 'STRESS',
    val: '28%',
    desc: 'Autonomic stress load remains low and balanced.',
    icon: Sparkles,
    posClass: 'bottom-16 right-4 sm:right-6',
  },
  adherence: {
    label: 'ADHERENCE',
    val: '91%',
    desc: 'Power Capsules taken consistently within window.',
    icon: Leaf,
    posClass: 'bottom-3 left-1/2 -translate-x-1/2',
  },
};

export const OrbitalBiometricCard: React.FC<{ adherencePct?: number }> = ({
  adherencePct = 91,
}) => {
  const [activeNode, setActiveNode] = useState<NodeKey>('recovery');
  const active =
    activeNode === 'adherence'
      ? { ...NODES.adherence, val: `${adherencePct}%` }
      : NODES[activeNode];

  return (
    <div className="med-card relative rounded-[20px] p-5 min-h-[370px] flex flex-col justify-between overflow-hidden">
      <div className="z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[#9CA396]">
          Focus:{' '}
          <strong className="text-[#A6C965]">
            {active.label} ({active.val})
          </strong>{' '}
          — {active.desc}
        </div>
        <span className="rounded-full border border-[#A6C965]/30 bg-[#A6C965]/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A6C965]">
          Orbital Scan
        </span>
      </div>

      {/* Central Anatomical Silhouette & Orbital Rings */}
      <div className="relative flex flex-1 items-center justify-center my-2">
        <svg
          viewBox="0 0 420 340"
          className="w-full max-w-[400px] h-[290px] opacity-95"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="vitaBodyGlow" cx="50%" cy="44%" r="50%">
              <stop offset="0%" stopColor="#A6C965" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#A6C965" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse
            cx="210"
            cy="168"
            rx="145"
            ry="125"
            fill="none"
            stroke="rgba(166,201,101,0.18)"
            strokeDasharray="2 5"
          />
          <line
            x1="88"
            y1="95"
            x2="180"
            y2="130"
            stroke="rgba(166,201,101,0.18)"
            strokeDasharray="2 4"
          />
          <line
            x1="322"
            y1="88"
            x2="232"
            y2="130"
            stroke="rgba(166,201,101,0.34)"
          />
          <line
            x1="90"
            y1="235"
            x2="185"
            y2="200"
            stroke="rgba(166,201,101,0.16)"
            strokeDasharray="2 4"
          />
          <line
            x1="320"
            y1="235"
            x2="235"
            y2="200"
            stroke="rgba(166,201,101,0.16)"
            strokeDasharray="2 4"
          />
          <circle cx="210" cy="155" r="90" fill="url(#vitaBodyGlow)" />
          <g fill="rgba(220,228,214,0.14)" stroke="rgba(242,244,239,0.28)" strokeWidth="1.2">
            <circle cx="210" cy="64" r="17" />
            <path d="M198 85 C176 90 165 104 162 125 L150 186 L163 190 L175 138 L182 188 L180 280 L196 280 L206 206 L214 206 L224 280 L240 280 L238 188 L245 138 L257 190 L270 186 L258 125 C255 104 244 90 222 85 Z" />
          </g>
          <circle cx="210" cy="122" r="4" fill="#A6C965" opacity="0.9" />
          <circle cx="210" cy="165" r="3.5" fill="#A6C965" opacity="0.65" />
          <circle cx="210" cy="64" r="3" fill="#A6C965" opacity="0.55" />
        </svg>

        {(Object.keys(NODES) as NodeKey[]).map((key) => {
          const item =
            key === 'adherence'
              ? { ...NODES[key], val: `${adherencePct}%` }
              : NODES[key];
          const Icon = item.icon;
          const isActive = activeNode === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveNode(key)}
              className={`absolute ${item.posClass} flex flex-col items-center text-center transition-transform hover:scale-105 focus:outline-none`}
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition-all ${
                  isActive
                    ? 'border-[#A6C965] bg-[#A6C965]/20 text-[#A6C965] shadow-[0_0_20px_rgba(166,201,101,0.3)]'
                    : 'border-white/15 bg-[#151813]/90 text-[#9CA396] hover:border-white/30'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span className="mt-1 text-[9px] font-semibold tracking-wider text-[#9CA396]">
                {item.label}
              </span>
              <span className="text-[11px] font-semibold text-[#F2F4EF]">{item.val}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
