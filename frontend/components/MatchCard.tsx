"use client";

import Link from "next/link";
import { formatTime } from "@/lib/format";
import type { Match } from "@/lib/types";
import { Crest, StatusPill } from "./ui";

export function MatchCard({ match }: { match: Match }) {
  const scored = match.score.home !== null && match.score.away !== null;

  return (
    <article className="match-card relative">
      <Link
        href={`/partido/${match.id}`}
        className="absolute inset-0 z-0 rounded-3xl"
        aria-label={`${match.home.shortName} contra ${match.away.shortName}`}
      />
      <div className="pointer-events-none relative z-10">
      <div className="mb-3 flex items-center justify-between gap-3 text-xs text-mist">
        <span className="flex min-w-0 items-center gap-2">
          {match.competition?.emblem && (
            <img src={match.competition.emblem} alt="" className="h-4 w-4 object-contain" />
          )}
          <span className="truncate">{match.competition?.name || "Competición"}</span>
          {match.matchday ? <span>· Jornada {match.matchday}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {!scored && <span className="font-display text-sm text-white">{formatTime(match.utcDate)}</span>}
          <StatusPill live={match.live} label={match.live && match.minute ? `${match.minute}'` : match.statusLabel} />
        </span>
      </div>
      <TeamLine team={match.home} value={scored ? match.score.home : null} emphasize={scored} />
      <div className="h-2" />
      <TeamLine team={match.away} value={scored ? match.score.away : null} emphasize={scored} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-mist">
        <span>
          {match.score.htHome !== null && match.score.htAway !== null
            ? `Descanso ${match.score.htHome}-${match.score.htAway}`
            : match.stageLabel || "Hora Colombia"}
        </span>
        <span className="text-lime">Análisis</span>
      </div>
      </div>
    </article>
  );
}

function TeamLine({
  team,
  value,
  emphasize,
}: {
  team: Match["home"];
  value: number | string | null;
  emphasize: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        href={`/equipo/${team.id}`}
        className="pointer-events-auto relative z-20 flex min-w-0 items-center gap-3 rounded-2xl py-0.5 outline-none hover:text-lime focus-visible:ring-2 focus-visible:ring-lime"
      >
        <Crest team={team} size={40} />
        <span className="truncate font-medium">{team.shortName || team.name}</span>
      </Link>
      <span className={`font-display text-2xl tabular-nums ${emphasize ? "text-white" : "text-mist"}`}>
        {value === null || value === undefined ? "" : value}
      </span>
    </div>
  );
}

export function MatchList({ matches }: { matches: Match[] }) {
  return (
    <div className="grid gap-3">
      {matches.map((match) => (
        <MatchCard key={match.id} match={match} />
      ))}
    </div>
  );
}
