"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { remember, useFetch } from "@/lib/api";
import { showValue } from "@/lib/format";
import type { Player } from "@/lib/types";
import { FavoriteButton } from "./AppState";
import { ErrorBox, SkeletonCards } from "./ui";

export function PlayerView() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const team = search.get("team");
  const path = `/api/players/${params.id}${team ? `?team=${team}` : ""}`;
  const { data, error, loading, reload } = useFetch<Player>(path);

  useEffect(() => {
    if (!data) return;
    void remember({
      entityType: "player",
      entityId: String(data.id),
      title: data.name,
      href: `/jugador/${data.id}${data.team?.id ? `?team=${data.team.id}` : ""}`,
    });
  }, [data]);

  if (loading && !data) return <SkeletonCards />;
  if (error || !data) return <ErrorBox message={error || "Jugador no disponible"} onRetry={() => void reload()} />;

  const stats = data.seasonStats;
  const initials = data.name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-4xl">
      <div className="panel flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-5">
          {data.photo ? (
            <img src={data.photo} alt={data.name} className="h-24 w-24 rounded-full object-cover" />
          ) : (
            <div className="grid h-24 w-24 place-items-center rounded-full bg-lime/15 font-display text-2xl text-lime">
              {initials}
            </div>
          )}
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-lime">{data.positionLabel}</p>
            <h1 className="font-display text-4xl">{data.name}</h1>
            <p className="mt-1 text-sm text-mist">
              {showValue(data.nationality)} · {data.age !== null ? `${data.age} años` : "Edad: información no disponible"}
            </p>
            {!data.photo && <p className="text-xs text-mist">Fotografía: {data.photoNote || "Información no disponible"}</p>}
          </div>
        </div>
        <FavoriteButton entityType="player" entityId={data.id} name={data.name} crest={null} teamId={data.team?.id} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Info label="Equipo" value={data.team?.name || "Información no disponible"} href={data.team ? `/equipo/${data.team.id}` : undefined} />
        <Info label="Dorsal" value={showValue(data.shirtNumber)} />
        <Info label="Partidos" value={showValue(stats?.playedMatches)} />
        <Info label="Minutos" value={showValue(stats?.minutes)} />
        <Info label="Goles" value={showValue(stats?.goals)} />
        <Info label="Asistencias" value={showValue(stats?.assists)} />
        <Info label="Penales" value={showValue(stats?.penalties)} />
        <Info label="Disponibilidad" value={data.availability?.medical || "Información no disponible"} />
      </div>

      <section className="panel mt-4">
        <h2 className="font-display text-xl">Rendimiento de temporada</h2>
        <p className="mt-2 text-sm text-mist">
          {stats?.available
            ? `${stats.competition || "Competición"} · los goles y asistencias salen de la tabla de goleadores de la API.`
            : stats?.note || "Información no disponible"}
        </p>
        <div className="mt-4 rounded-2xl border border-dashed border-white/10 p-4 text-sm text-mist">
          {data.trend?.note || "Información no disponible"}
        </div>
        <p className="mt-4 text-sm text-mist">{data.availability?.note}</p>
      </section>
    </div>
  );
}

function Info({ label, value, href }: { label: string; value: string; href?: string }) {
  const body = (
    <div className="panel h-full">
      <p className="text-xs text-mist">{label}</p>
      <p className="mt-1 font-display text-xl">{value}</p>
    </div>
  );
  if (!href) return body;
  return (
    <Link href={href} className="block hover:text-lime">
      {body}
    </Link>
  );
}
