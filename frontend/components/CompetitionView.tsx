"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useFetch } from "@/lib/api";
import type { CompetitionDetail, StandingRow } from "@/lib/types";
import { Crest, ErrorBox, FormPills, SkeletonCards } from "./ui";

const KINDS = [
  ["TOTAL", "Total"],
  ["HOME", "Local"],
  ["AWAY", "Visitante"],
] as const;

export function CompetitionView() {
  const params = useParams<{ code: string }>();
  const { data, error, loading, reload } = useFetch<CompetitionDetail>(`/api/competitions/${params.code}`);
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("TOTAL");

  if (loading && !data) return <SkeletonCards />;
  if (error || !data) return <ErrorBox message={error || "Competición no disponible"} onRetry={() => void reload()} />;

  const rows = data.tables[kind] || [];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex items-center gap-4">
        {data.competition.emblem && <img src={data.competition.emblem} alt="" className="h-14 w-14 object-contain" />}
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-lime">Competición</p>
          <h1 className="font-display text-4xl">{data.competition.name}</h1>
          <p className="text-sm text-mist">
            Jornada {data.season?.currentMatchday ?? "información no disponible"}
          </p>
        </div>
      </div>
      <div className="mb-4 flex gap-2">
        {KINDS.map(([id, label]) => (
          <button key={id} onClick={() => setKind(id)} className={`chip ${kind === id ? "chip-active" : ""}`}>
            {label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="panel text-sm text-mist">Información no disponible</p>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-white/10">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-mist">
              <tr>
                {["#", "Equipo", "PJ", "G", "E", "P", "GF", "GC", "DG", "Pts", "Forma"].map((head) => (
                  <th key={head} className="px-3 py-3 font-medium">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <TableRow key={`${row.team?.id}-${index}`} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section className="mt-6">
        <h2 className="mb-3 font-display text-xl">Goleadores</h2>
        {data.scorers.length === 0 ? (
          <p className="panel text-sm text-mist">Información no disponible</p>
        ) : (
          <div className="grid gap-2">
            {data.scorers.map((item, index) => (
              <Link
                key={item.player.id}
                href={`/jugador/${item.player.id}${item.team ? `?team=${item.team.id}` : ""}`}
                className="panel flex items-center gap-4 py-3"
              >
                <span className="w-6 font-display text-lime">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p>{item.player.name}</p>
                  <p className="text-xs text-mist">{item.team?.name || "Información no disponible"}</p>
                </div>
                <span className="text-sm text-mist">{item.playedMatches ?? "–"} PJ</span>
                <span className="font-display text-xl">{item.goals ?? "–"}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function TableRow({ row }: { row: StandingRow }) {
  if (!row.team) return null;
  return (
    <tr className="border-t border-white/5">
      <td className="px-3 py-3 font-display text-lime">{row.position}</td>
      <td className="px-3 py-3">
        <Link href={`/equipo/${row.team.id}`} className="flex items-center gap-2 hover:text-lime">
          <Crest team={row.team} size={28} />
          {row.team.shortName}
        </Link>
      </td>
      <td className="px-3 py-3">{row.played}</td>
      <td className="px-3 py-3">{row.won}</td>
      <td className="px-3 py-3">{row.draw}</td>
      <td className="px-3 py-3">{row.lost}</td>
      <td className="px-3 py-3">{row.goalsFor}</td>
      <td className="px-3 py-3">{row.goalsAgainst}</td>
      <td className="px-3 py-3">{row.goalDifference}</td>
      <td className="px-3 py-3 font-semibold">{row.points}</td>
      <td className="px-3 py-3">
        <FormPills form={row.form} />
      </td>
    </tr>
  );
}
