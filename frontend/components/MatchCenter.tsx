"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { remember, useFetch } from "@/lib/api";
import { formatDay, formatTime, formatUpdated, showValue } from "@/lib/format";
import type { MatchDetail, Player, Prediction, TeamProfile } from "@/lib/types";
import { Donut, ProbabilityBars, StatBlock } from "./Charts";
import { MatchList } from "./MatchCard";
import { Crest, ErrorBox, FormPills, SkeletonCards, StatusPill } from "./ui";

const TABS = [
  ["estadisticas", "Estadísticas"],
  ["alineaciones", "Alineaciones"],
  ["analisis", "Análisis"],
  ["historial", "Historial"],
  ["predicciones", "Predicciones"],
] as const;

export function MatchCenter() {
  const params = useParams<{ id: string }>();
  const detail = useFetch<MatchDetail>(`/api/matches/${params.id}`);
  const prediction = useFetch<Prediction>(`/api/matches/${params.id}/prediction`);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("estadisticas");

  useEffect(() => {
    if (!detail.data) return;
    const match = detail.data;
    void remember({
      entityType: "match",
      entityId: String(match.id),
      title: `${match.home.shortName} vs ${match.away.shortName}`,
      href: `/partido/${match.id}`,
    });
  }, [detail.data]);

  useEffect(() => {
    if (!detail.data?.live) return;
    const timer = window.setInterval(() => void detail.reload(), 20000);
    return () => window.clearInterval(timer);
  }, [detail.data?.live, detail.reload]);

  if (detail.loading && !detail.data) return <SkeletonCards />;
  if (detail.error || !detail.data) return <ErrorBox message={detail.error || "Partido no disponible"} onRetry={() => void detail.reload()} />;

  const match = detail.data;
  const scored = match.score.home !== null && match.score.away !== null;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-lime">Centro de análisis</p>
        </div>
        <Link href={`/explorador/${match.id}`} className="rounded-full bg-lime px-4 py-2 text-sm font-semibold text-ink">
          Abrir Match Explorer
        </Link>
      </div>
      <div className="mt-3 panel">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 text-sm text-mist">
          <span className="flex items-center gap-2">
            {match.competition?.emblem && <img src={match.competition.emblem} alt="" className="h-5 w-5 object-contain" />}
            <Link href={match.competition?.code ? `/competicion/${match.competition.code}` : "/"} className="hover:text-lime">
              {match.competition?.name}
            </Link>
            <span>· {formatDay(match.utcDate)}</span>
            {match.matchday ? <span>· Jornada {match.matchday}</span> : null}
          </span>
          <StatusPill live={match.live} label={match.statusLabel} />
        </div>
        <div className="grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
          <Club team={match.home} />
          <div className="text-center">
            <p className="font-display text-5xl tabular-nums md:text-6xl">
              {scored ? `${match.score.home} - ${match.score.away}` : formatTime(match.utcDate)}
            </p>
            <p className="mt-2 text-sm text-mist">
              {match.score.htHome !== null ? `Descanso ${match.score.htHome}-${match.score.htAway}` : match.stageLabel}
            </p>
            {match.live && <p className="mt-1 text-xs text-lime">El marcador se actualiza solo mientras el partido sigue en vivo.</p>}
          </div>
          <Club team={match.away} align="right" />
        </div>
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-mist">
          <span>Estadio: {showValue(match.venue)}</span>
          <span>Árbitro: {showValue(match.referee)}</span>
          {match.lastUpdated && <span>Actualizado: {formatUpdated(match.lastUpdated)}</span>}
        </div>
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto">
        {TABS.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`chip ${tab === id ? "chip-active" : ""}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === "estadisticas" && <StatsTab match={match} />}
        {tab === "alineaciones" && <LineupsTab match={match} />}
        {tab === "analisis" && <AnalysisTab prediction={prediction} />}
        {tab === "historial" && <HistoryTab prediction={prediction} />}
        {tab === "predicciones" && <PredictionTab prediction={prediction} />}
      </div>
    </div>
  );
}

function Club({ team, align = "left" }: { team: MatchDetail["home"]; align?: "left" | "right" }) {
  return (
    <div className={`flex items-center gap-4 ${align === "right" ? "md:flex-row-reverse md:text-right" : ""}`}>
      <Crest team={team} size={88} linked />
      <div>
        <Link href={`/equipo/${team.id}`} className="font-display text-2xl hover:text-lime">
          {team.shortName || team.name}
        </Link>
        <p className="text-sm text-mist">{team.name}</p>
      </div>
    </div>
  );
}

function StatsTab({ match }: { match: MatchDetail }) {
  const comparison = match.seasonComparison;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="panel">
        <h3 className="font-display text-xl">Estadísticas del partido</h3>
        <p className="mb-4 mt-1 text-sm text-mist">Posesión, remates, xG, pases, córners, faltas y tarjetas.</p>
        <StatBlock rows={match.matchStats} />
      </section>
      <section className="panel">
        <h3 className="font-display text-xl">Comparación de temporada</h3>
        <p className="mb-4 mt-1 text-sm text-mist">{comparison.note}</p>
        {comparison.available && comparison.rows ? (
          <>
            <div className="mb-4 flex items-center justify-between gap-3 text-sm">
              <span>
                {match.home.tla} · puesto {showValue(comparison.homePosition)}
              </span>
              <span>
                {match.away.tla} · puesto {showValue(comparison.awayPosition)}
              </span>
            </div>
            <div className="mb-4 flex justify-between gap-4">
              <FormPills form={comparison.homeForm} />
              <FormPills form={comparison.awayForm} />
            </div>
            <StatBlock rows={comparison.rows} />
          </>
        ) : (
          <p className="text-sm text-mist">Información no disponible</p>
        )}
      </section>
    </div>
  );
}

function LineupsTab({ match }: { match: MatchDetail }) {
  const home = useFetch<TeamProfile>(`/api/teams/${match.home.id}`);
  const away = useFetch<TeamProfile>(`/api/teams/${match.away.id}`);
  return (
    <div>
      <p className="mb-4 text-sm text-mist">{match.lineupNote} Abajo está la plantilla actual, no el once inicial.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <SquadCard title={match.home.name} teamId={match.home.id} state={home} />
        <SquadCard title={match.away.name} teamId={match.away.id} state={away} />
      </div>
    </div>
  );
}

function SquadCard({
  title,
  teamId,
  state,
}: {
  title: string;
  teamId: number;
  state: ReturnType<typeof useFetch<TeamProfile>>;
}) {
  if (state.loading && !state.data) return <div className="panel h-48 animate-pulse" />;
  if (state.error || !state.data) return <ErrorBox message={state.error || "Información no disponible"} onRetry={() => void state.reload()} />;
  const groups = groupSquad(state.data.squad);
  return (
    <section className="panel">
      <h3 className="mb-3 font-display text-xl">{title}</h3>
      {groups.map(([position, players]) => (
        <div key={position} className="mb-4">
          <p className="mb-2 text-[11px] uppercase tracking-[0.16em] text-lime">{position}</p>
          <div className="space-y-1">
            {players.map((player) => (
              <Link
                key={player.id}
                href={`/jugador/${player.id}?team=${teamId}`}
                className="flex items-center justify-between rounded-xl px-2 py-1.5 text-sm hover:bg-white/5"
              >
                <span>{player.name}</span>
                <span className="text-mist">{player.nationality || "Información no disponible"}</span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function groupSquad(players: Player[]) {
  const order = ["Portero", "Defensa", "Centrocampista", "Delantero", "Información no disponible"];
  const buckets = new Map<string, Player[]>();
  for (const player of players) {
    const key = player.positionLabel || "Información no disponible";
    buckets.set(key, [...(buckets.get(key) || []), player]);
  }
  return [...buckets.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
}

function AnalysisTab({ prediction }: { prediction: ReturnType<typeof useFetch<Prediction>> }) {
  if (prediction.loading && !prediction.data) return <SkeletonCards />;
  if (prediction.error || !prediction.data) return <ErrorBox message={prediction.error || "Información no disponible"} onRetry={() => void prediction.reload()} />;
  const data = prediction.data;
  return (
    <section className="panel">
      <h3 className="font-display text-2xl">Análisis de IA</h3>
      <p className="mt-1 text-sm text-mist">
        {data.explanation === "openai"
          ? "Texto redactado con OpenAI a partir de las cifras del modelo, sin agregar datos."
          : "Explicación construida con las variables del modelo estadístico Poisson–Dixon-Coles."}
      </p>
      <div className="mt-5 space-y-4 text-sm leading-6 text-white/90">
        {data.analysis.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </section>
  );
}

function HistoryTab({ prediction }: { prediction: ReturnType<typeof useFetch<Prediction>> }) {
  if (prediction.loading && !prediction.data) return <SkeletonCards />;
  if (prediction.error || !prediction.data) return <ErrorBox message={prediction.error || "Información no disponible"} onRetry={() => void prediction.reload()} />;
  const h2h = prediction.data.h2h;
  if (!h2h?.available) return <p className="panel text-sm text-mist">Información no disponible</p>;
  return (
    <section>
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Summary value={h2h.homeWins ?? 0} label="Victorias local" />
        <Summary value={h2h.draws ?? 0} label="Empates" />
        <Summary value={h2h.awayWins ?? 0} label="Victorias visita" />
      </div>
      <MatchList matches={h2h.matches} />
    </section>
  );
}

function PredictionTab({ prediction }: { prediction: ReturnType<typeof useFetch<Prediction>> }) {
  if (prediction.loading && !prediction.data) {
    return <p className="panel text-sm text-mist">Calculando el modelo con los partidos reales de la competición…</p>;
  }
  if (prediction.error || !prediction.data) return <ErrorBox message={prediction.error || "Información no disponible"} onRetry={() => void prediction.reload()} />;
  const data = prediction.data;
  if (!data.available || !data.probabilities || !data.lambdas || !data.overUnder || !data.scorelines) {
    return (
      <section className="panel">
        <h3 className="font-display text-2xl">Predicción</h3>
        <p className="mt-3 text-sm text-mist">{data.reason || "Información no disponible"}</p>
      </section>
    );
  }
  const probs = data.probabilities;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="panel">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-2xl">Probabilidades</h3>
          <span className="rounded-full bg-white/5 px-3 py-1 text-xs uppercase tracking-wide text-mist">Confianza {data.confidence}</span>
        </div>
        <div className="flex flex-col items-center gap-6 md:flex-row">
          <Donut
            parts={[
              { label: "Local", value: probs.home, color: "#c6f135" },
              { label: "Empate", value: probs.draw, color: "#9aa394" },
              { label: "Visita", value: probs.away, color: "#7ee7ff" },
            ]}
          />
          <div className="w-full">
            <ProbabilityBars
              home={probs.home}
              draw={probs.draw}
              away={probs.away}
              homeName={data.match?.home.shortName || "Local"}
              awayName={data.match?.away.shortName || "Visita"}
            />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
          <Summary value={data.lambdas.home.toFixed(2)} label="λ local" />
          <Summary value={data.lambdas.away.toFixed(2)} label="λ visita" />
          <Summary value={`${data.overUnder.over.toFixed(1)}%`} label="Más de 2.5" />
          <Summary value={`${data.overUnder.under.toFixed(1)}%`} label="Menos de 2.5" />
        </div>
        <p className="mt-3 text-xs text-mist">{data.expectedGoals?.label}</p>
      </section>
      <section className="panel">
        <h3 className="font-display text-xl">Posibles resultados</h3>
        <div className="mt-4 space-y-2">
          {data.scorelines.map((line) => (
            <div key={`${line.home}-${line.away}`} className="flex items-center justify-between rounded-2xl bg-white/[0.03] px-3 py-2">
              <span className="font-display text-lg">
                {line.home} - {line.away}
              </span>
              <span className="text-sm text-lime">{line.probability.toFixed(1)}%</span>
            </div>
          ))}
        </div>
        <details className="mt-5 text-sm text-mist">
          <summary className="cursor-pointer text-white">Cómo se calcula</summary>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            {data.methodology.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}

function Summary({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.03] px-3 py-3">
      <p className="font-display text-2xl text-lime">{value}</p>
      <p className="text-xs text-mist">{label}</p>
    </div>
  );
}
