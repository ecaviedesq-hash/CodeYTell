"use client";

import type { StatRow } from "@/lib/types";

export function CompareBar({ home, away }: { home: number; away: number }) {
  const left = Math.max(home, 0);
  const right = Math.max(away, 0);
  const total = left + right;
  const homePct = total === 0 ? 50 : (left / total) * 100;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-white/5">
      <div className="bg-lime" style={{ width: `${homePct}%` }} />
      <div className="bg-ice" style={{ width: `${100 - homePct}%` }} />
    </div>
  );
}

export function StatBlock({ rows }: { rows: StatRow[] }) {
  return (
    <div className="space-y-4">
      {rows.map((row) => {
        const missing = row.home === null || row.away === null;
        return (
          <div key={row.key}>
            <div className="mb-1.5 grid grid-cols-[4.5rem_1fr_4.5rem] items-center gap-2 text-sm">
              <span className="text-right font-display text-base text-lime">
                {missing ? "" : row.home}
              </span>
              <span className="text-center text-mist">{row.label}</span>
              <span className="font-display text-base text-ice">{missing ? "" : row.away}</span>
            </div>
            {missing ? (
              <p className="text-center text-xs text-mist">Información no disponible</p>
            ) : (
              <CompareBar home={Number(row.home)} away={Number(row.away)} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Donut({
  parts,
}: {
  parts: { value: number; color: string; label: string }[];
}) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <svg viewBox="0 0 120 120" className="h-44 w-44">
      <g transform="rotate(-90 60 60)">
        {parts.map((part) => {
          const length = (Math.max(part.value, 0) / 100) * circumference;
          const circle = (
            <circle
              key={part.label}
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke={part.color}
              strokeWidth="12"
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
            />
          );
          offset += length;
          return circle;
        })}
      </g>
    </svg>
  );
}

export function ProbabilityBars({
  home,
  draw,
  away,
  homeName,
  awayName,
}: {
  home: number;
  draw: number;
  away: number;
  homeName: string;
  awayName: string;
}) {
  const rows = [
    { label: homeName, value: home, color: "bg-lime" },
    { label: "Empate", value: draw, color: "bg-white/50" },
    { label: awayName, value: away, color: "bg-ice" },
  ];
  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{row.label}</span>
            <span className="font-display">{row.value.toFixed(1)}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/5">
            <div className={`h-2 rounded-full ${row.color}`} style={{ width: `${row.value}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
