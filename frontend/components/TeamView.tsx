"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { remember, useFetch } from "@/lib/api";
import { showValue } from "@/lib/format";
import type { StandingRow, TeamProfile } from "@/lib/types";
import { FavoriteButton } from "./AppState";
import { MatchList } from "./MatchCard";
import { ErrorBox, FormPills, SkeletonCards } from "./ui";

export function TeamView() {
  const params = useParams<{ id: string }>();
  const { data, error, loading, reload } = useFetch<TeamProfile>(`/api/teams/${params.id}`);

  useEffect(() => {
    if (!data) return;
    void remember({ entityType: "team", entityId: String(data.id), title: data.name, href: `/equipo/${data.id}` });
  }, [data]);

  if (loading && !data) return <SkeletonCards />;
  if (error || !data) return <ErrorBox message={error || "Equipo no disponible"} onRetry={() => void reload()} />;

  const groups = ["Portero", "Defensa", "Centrocampista", "Delantero"];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="panel flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-5">
          {data.crest && <img src={data.crest} alt={`Escudo de ${data.name}`} className="h-24 w-24 object-contain" />}
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-lime">{data.country || "País no disponible"}</p>
            <h1 className="font-display text-4xl">{data.name}</h1>
            <p className="mt-1 text-sm text-mist">
              {data.venue || "Estadio: información no disponible"} · Fundado: {showValue(data.founded)}
            </p>
            <p className="text-sm text-mist">Entrenador: {showValue(data.coach)} · Colores: {showValue(data.clubColors)}</p>
          </div>
        </div>
        <FavoriteButton entityType="team" entityId={data.id} name={data.name} crest={data.crest} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {data.competitions.map((competition) => (
          <Link key={competition.code} href={`/competicion/${competition.code}`} className="chip">
            {competition.name}
          </Link>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Record title="Temporada" row={data.standing} />
        <Record title="Como local" row={data.standing?.homeRecord || null} />
        <Record title="Como visitante" row={data.standing?.awayRecord || null} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-display text-xl">Últimos resultados</h2>
          {data.results.length ? <MatchList matches={data.results} /> : <p className="panel text-sm text-mist">Información no disponible</p>}
        </section>
        <section>
          <h2 className="mb-3 font-display text-xl">Próximos partidos</h2>
          {data.upcoming.length ? <MatchList matches={data.upcoming} /> : <p className="panel text-sm text-mist">Información no disponible</p>}
        </section>
      </div>

      <section className="mt-6">
        <h2 className="mb-3 font-display text-xl">Plantilla</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((position) => {
            const players = data.squad.filter((player) => player.positionLabel === position);
            if (!players.length) return null;
            return (
              <div key={position} className="panel">
                <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-lime">{position}</p>
                <div className="space-y-1">
                  {players.map((player) => (
                    <Link key={player.id} href={`/jugador/${player.id}?team=${data.id}`} className="flex items-center justify-between rounded-xl px-2 py-2 text-sm hover:bg-white/5">
                      <span>{player.name}</span>
                      <span className="text-mist">{player.nationality || "Información no disponible"}</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Record({ title, row }: { title: string; row: StandingRow | null }) {
  if (!row) {
    return (
      <section className="panel">
        <h2 className="font-display text-lg">{title}</h2>
        <p className="mt-2 text-sm text-mist">Información no disponible</p>
      </section>
    );
  }
  return (
    <section className="panel">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-lg">{title}</h2>
        <FormPills form={row.form} />
      </div>
      {row.position != null ? (
        <>
          <p className="mt-2 font-display text-4xl text-lime">{row.position}</p>
          <p className="text-xs text-mist">Puesto · {row.points ?? "–"} pts</p>
        </>
      ) : (
        <>
          <p className="mt-2 font-display text-4xl text-lime">{row.points ?? "–"}</p>
          <p className="text-xs text-mist">Puntos en los partidos disponibles</p>
        </>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <Fact label="PJ" value={row.played} />
        <Fact label="DG" value={row.goalDifference} />
        <Fact label="GF" value={row.goalsFor} />
        <Fact label="GC" value={row.goalsAgainst} />
      </dl>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-xl bg-white/[0.03] px-3 py-2">
      <dt className="text-mist">{label}</dt>
      <dd>{value ?? "Información no disponible"}</dd>
    </div>
  );
}
