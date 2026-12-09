"use client";

import Link from "next/link";
import { useState } from "react";
import { api, useFetch } from "@/lib/api";
import { formatUpdated } from "@/lib/format";
import type { Availability, SearchResponse } from "@/lib/types";
import { ErrorBox } from "./ui";

export function InjuriesView() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [teamId, setTeamId] = useState<number | null>(null);
  const report = useFetch<Availability>(teamId ? `/api/teams/${teamId}/availability` : null);

  const search = (value: string) => {
    setQuery(value);
    if (value.trim().length < 2) {
      setResults(null);
      return;
    }
    void api<SearchResponse>(`/api/search?q=${encodeURIComponent(value.trim())}`)
      .then(setResults)
      .catch(() => setResults(null));
  };

  return (
    <div className="mx-auto max-w-5xl">
      <p className="text-[11px] uppercase tracking-[0.18em] text-lime">Disponibilidad</p>
      <h1 className="font-display text-4xl">Estado físico y lesiones</h1>
      <p className="mt-2 max-w-2xl text-sm text-mist">
        Los reportes médicos confirmados se separan de la estimación de calendario. Si la API no trae un dato, se muestra como información no disponible.
      </p>
      <label className="mt-5 block">
        <span className="text-sm text-mist">Equipo</span>
        <input
          value={query}
          onChange={(event) => search(event.target.value)}
          placeholder="Busca un club, por ejemplo Arsenal"
          className="mt-2 w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 outline-none focus:border-lime/50"
        />
      </label>
      {results && results.teams.length > 0 && (
        <div className="mt-2 overflow-hidden rounded-2xl border border-white/10">
          {results.teams.map((team) => (
            <button
              key={team.id}
              onClick={() => {
                setTeamId(team.id);
                setQuery(team.name);
                setResults(null);
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-white/5"
            >
              {team.crest && <img src={team.crest} alt="" className="h-6 w-6 object-contain" />}
              {team.name}
            </button>
          ))}
        </div>
      )}
      {!teamId && <p className="mt-6 text-sm text-mist">Elige un equipo para ver su disponibilidad.</p>}
      {report.error && <div className="mt-4"><ErrorBox message={report.error} onRetry={() => void report.reload()} /></div>}
      {report.data && <Report data={report.data} />}
    </div>
  );
}

function Report({ data }: { data: Availability }) {
  const fields = [
    ["Jugadores lesionados", data.medical.injured],
    ["Tipo de lesión", data.medical.injuryType],
    ["Recuperación estimada", data.medical.recovery],
    ["Suspendidos", data.medical.suspended],
    ["En duda", data.medical.doubtful],
    ["Minutos acumulados", data.medical.minutes],
  ];
  return (
    <div className="mt-6 space-y-4">
      <div className="flex items-center gap-3">
        {data.team.crest && <img src={data.team.crest} alt="" className="h-10 w-10 object-contain" />}
        <div>
          <Link href={`/equipo/${data.team.id}`} className="font-display text-2xl hover:text-lime">
            {data.team.name}
          </Link>
          <p className="text-xs text-mist">Actualizado: {formatUpdated(data.updatedAt)}</p>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-white/15 bg-white/[0.02] p-5">
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist">Reporte médico</p>
          <h2 className="mt-1 font-display text-xl">Confirmado por la fuente</h2>
          <p className="mt-2 text-sm text-mist">{data.medical.note}</p>
          <dl className="mt-4 space-y-3">
            {fields.map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 text-sm">
                <dt className="text-mist">{label}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="rounded-3xl border border-lime/30 bg-lime/5 p-5">
          <p className="text-[11px] uppercase tracking-[0.16em] text-lime">Estimación estadística</p>
          <h2 className="mt-1 font-display text-xl">Carga de calendario</h2>
          <p className="mt-2 text-sm text-mist">{data.calendar.note}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Metric value={data.calendar.matchesLast14Days} label="Partidos en 14 días" />
            <Metric value={data.calendar.matchesLast30Days} label="Partidos en 30 días" />
            <Metric value={data.calendar.daysSinceLastMatch} label="Días desde el último" />
            <Metric value={data.calendar.daysUntilNext} label="Días para el próximo" />
          </div>
        </section>
      </div>
      <section className="panel">
        <h2 className="font-display text-xl">Plantilla</h2>
        <p className="mb-3 mt-1 text-sm text-mist">Ningún jugador tiene un parte médico en la API. El estado no se inventa.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {data.squad.map((player) => (
            <Link key={player.id} href={`/jugador/${player.id}?team=${data.team.id}`} className="flex items-center justify-between rounded-2xl bg-white/[0.03] px-3 py-2 text-sm hover:bg-white/5">
              <span>
                {player.name}
                <span className="ml-2 text-xs text-mist">{player.positionLabel}</span>
              </span>
              <span className="rounded-full bg-white/5 px-2 py-1 text-[11px] text-mist">{player.medicalStatus}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function Metric({ value, label }: { value: number | null; label: string }) {
  return (
    <div className="rounded-2xl bg-ink/40 px-3 py-3">
      <p className="font-display text-3xl">{value ?? "–"}</p>
      <p className="text-xs text-mist">{label}</p>
      {value === null && <p className="text-xs text-mist">Información no disponible</p>}
    </div>
  );
}
