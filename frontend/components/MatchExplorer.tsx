"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, remember } from "@/lib/api";
import { formatDay, formatTime, showValue } from "@/lib/format";
import type { ExplorerPlayer, ExplorerSide, MatchExplorerData } from "@/lib/types";
import { ProbabilityBars } from "./Charts";
import { MatchList } from "./MatchCard";
import { ErrorBox, FormPills, SkeletonCards, StatusPill } from "./ui";

type SideKey = "home" | "away";

export function MatchExplorer() {
  const params = useParams<{ id: string }>();
  const [windowSize, setWindowSize] = useState(10);
  const [unavailable, setUnavailable] = useState<{ home: number[]; away: number[] }>({ home: [], away: [] });
  const [data, setData] = useState<MatchExplorerData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focus, setFocus] = useState<SideKey>("home");
  const [selectedPlayer, setSelectedPlayer] = useState<{ side: SideKey; player: ExplorerPlayer } | null>(null);
  const [crestPulse, setCrestPulse] = useState<SideKey | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const load = async (nextWindow = windowSize, nextUnavailable = unavailable) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await api<MatchExplorerData>(`/api/matches/${params.id}/explorer`, {
        method: "POST",
        body: JSON.stringify({
          window: nextWindow,
          unavailableHome: nextUnavailable.home,
          unavailableAway: nextUnavailable.away,
        }),
      });
      setData(payload);
      setWindowSize(payload.window);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo abrir Match Explorer.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // Solo al montar o cambiar el partido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  useEffect(() => {
    if (!data?.match) return;
    void remember({
      entityType: "match",
      entityId: String(data.match.id),
      title: `Explorer · ${data.match.home.shortName} vs ${data.match.away.shortName}`,
      href: `/explorador/${data.match.id}`,
    });
  }, [data?.match]);

  useEffect(() => {
    const nodes = document.querySelectorAll(".reveal");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) entry.target.classList.add("reveal-in");
        }
      },
      { threshold: 0.12 },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [data, focus, selectedPlayer, loading]);

  const side = data ? data[focus] : null;
  const opposite = data ? data[focus === "home" ? "away" : "home"] : null;

  const togglePlayer = (sideKey: SideKey, playerId: number) => {
    const next = {
      ...unavailable,
      [sideKey]: unavailable[sideKey].includes(playerId)
        ? unavailable[sideKey].filter((id) => id !== playerId)
        : [...unavailable[sideKey], playerId],
    };
    setUnavailable(next);
    void load(windowSize, next);
  };

  const openTeam = (sideKey: SideKey) => {
    setFocus(sideKey);
    setCrestPulse(sideKey);
    window.setTimeout(() => setCrestPulse(null), 700);
    panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const selectPlayer = (sideKey: SideKey, player: ExplorerPlayer) => {
    setSelectedPlayer({ side: sideKey, player });
    setFocus(sideKey);
  };

  if (loading && !data) return <SkeletonCards />;
  if (error && !data) return <ErrorBox message={error} onRetry={() => void load()} />;
  if (!data || !side) return <ErrorBox message="Match Explorer no disponible" onRetry={() => void load()} />;

  const match = data.match;
  const scenario = data.scenario;
  const probs = scenario.probabilities;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="reveal flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-lime">Match Explorer</p>
          <h1 className="font-display text-3xl md:text-4xl">Explora el partido</h1>
          <p className="mt-1 text-sm text-mist">
            Escudos, forma reciente, estado físico y escenarios de alineación en un solo panel.
          </p>
        </div>
        <Link href={`/partido/${match.id}`} className="chip">
          Volver al análisis
        </Link>
      </div>

      <section className="reveal panel mt-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm text-mist">
          <span>
            {match.competition?.name} · {formatDay(match.utcDate)}
            {match.matchday ? ` · Jornada ${match.matchday}` : ""}
          </span>
          <StatusPill live={match.live} label={match.statusLabel} />
        </div>
        <div className="grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
          <ExplorerCrest
            side={data.home}
            active={focus === "home"}
            pulse={crestPulse === "home"}
            onOpen={() => openTeam("home")}
          />
          <div className="text-center">
            <p className="font-display text-4xl md:text-5xl">
              {match.score.home !== null && match.score.away !== null
                ? `${match.score.home} - ${match.score.away}`
                : formatTime(match.utcDate)}
            </p>
            <p className="mt-2 text-sm text-mist">{match.stageLabel || "Partido"}</p>
          </div>
          <ExplorerCrest
            side={data.away}
            active={focus === "away"}
            pulse={crestPulse === "away"}
            align="right"
            onOpen={() => openTeam("away")}
          />
        </div>
        <p className="mt-4 text-center text-xs text-mist">Haz clic en un escudo para ver sus estadísticas con animación.</p>
      </section>

      <div className="reveal mt-4 flex flex-wrap gap-2">
        {[5, 10, 20].map((size) => (
          <button
            key={size}
            className={`chip ${windowSize === size ? "chip-active" : ""}`}
            onClick={() => {
              setWindowSize(size);
              void load(size, unavailable);
            }}
          >
            Últimos {size}
          </button>
        ))}
        <button
          className="chip"
          onClick={() => {
            setUnavailable({ home: [], away: [] });
            void load(windowSize, { home: [], away: [] });
          }}
        >
          Restablecer alineación
        </button>
      </div>

      <div ref={panelRef} className="mt-4 grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <section className={`reveal panel team-spotlight ${focus === "home" ? "ring-1 ring-lime/40" : focus === "away" ? "ring-1 ring-ice/40" : ""}`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-lime">Equipo enfocado</p>
              <h2 className="font-display text-2xl">{side.team.name}</h2>
              <p className="text-sm text-mist">{side.team.country || "País: información no disponible"}</p>
            </div>
            <FormPills form={side.form.form} />
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <Metric label="Partidos" value={side.form.n} />
            <Metric label="Puntos" value={side.form.points} />
            <Metric label="GF media" value={side.form.gf ?? "N/D"} />
            <Metric label="GC media" value={side.form.ga ?? "N/D"} />
          </div>
          {side.standing && (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Metric label="Puesto" value={side.standing.position ?? "N/D"} />
              <Metric label="Pts temporada" value={side.standing.points ?? "N/D"} />
              <Metric label="DG" value={side.standing.goalDifference ?? "N/D"} />
            </div>
          )}
          <div className="mt-5">
            <h3 className="mb-2 font-display text-lg">Últimos {windowSize} partidos</h3>
            {side.recentMatches.length ? (
              <MatchList matches={side.recentMatches} />
            ) : (
              <p className="text-sm text-mist">Información no disponible</p>
            )}
          </div>
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-mist">Carga de calendario</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="14 días" value={side.calendar.matchesLast14Days} />
              <Metric label="30 días" value={side.calendar.matchesLast30Days} />
              <Metric label="Desde último" value={side.calendar.daysSinceLastMatch ?? "N/D"} />
              <Metric label="Hasta próximo" value={side.calendar.daysUntilNext ?? "N/D"} />
            </div>
            <p className="mt-3 text-xs text-mist">{side.calendar.note}</p>
          </div>
        </section>

        <section className="reveal panel">
          <h2 className="font-display text-xl">Probabilidades del escenario</h2>
          {loading && <p className="mt-2 text-sm text-mist">Recalculando…</p>}
          {!probs || !scenario.available ? (
            <p className="mt-3 text-sm text-mist">{scenario.reason || "Información no disponible"}</p>
          ) : (
            <>
              <div className="mt-4">
                <ProbabilityBars
                  home={probs.home}
                  draw={probs.draw}
                  away={probs.away}
                  homeName={data.home.team.shortName}
                  awayName={data.away.team.shortName}
                />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Metric label="λ local" value={scenario.lambdas?.home ?? "N/D"} />
                <Metric label="λ visita" value={scenario.lambdas?.away ?? "N/D"} />
              </div>
              {data.delta && (
                <div className="mt-4 rounded-2xl border border-lime/20 bg-lime/5 p-3 text-sm">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-lime">Cambio vs base</p>
                  <p className="mt-2">
                    Local {signed(data.delta.home)} · Empate {signed(data.delta.draw)} · Visita {signed(data.delta.away)}
                  </p>
                  <p className="mt-1 text-mist">
                    λ {signed(data.delta.lambdaHome)} / {signed(data.delta.lambdaAway)}
                  </p>
                </div>
              )}
              {scenario.scorelines && (
                <div className="mt-4 space-y-2">
                  {scenario.scorelines.slice(0, 4).map((line) => (
                    <div key={`${line.home}-${line.away}`} className="flex justify-between rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
                      <span className="font-display">
                        {line.home}-{line.away}
                      </span>
                      <span className="text-lime">{line.probability.toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {opposite && (
            <p className="mt-4 text-xs text-mist">
              También puedes enfocar a {opposite.team.shortName} con su escudo.
            </p>
          )}
        </section>
      </div>

      <section className="reveal mt-4 grid gap-4 lg:grid-cols-2">
        <SquadBoard
          title={data.home.team.shortName}
          side="home"
          players={data.home.squad}
          selectedId={selectedPlayer?.side === "home" ? selectedPlayer.player.id : null}
          onSelect={(player) => selectPlayer("home", player)}
          onToggle={(id) => togglePlayer("home", id)}
        />
        <SquadBoard
          title={data.away.team.shortName}
          side="away"
          players={data.away.squad}
          selectedId={selectedPlayer?.side === "away" ? selectedPlayer.player.id : null}
          onSelect={(player) => selectPlayer("away", player)}
          onToggle={(id) => togglePlayer("away", id)}
        />
      </section>

      {selectedPlayer && (
        <PlayerStatus
          side={selectedPlayer.side === "home" ? data.home : data.away}
          player={selectedPlayer.player}
          onClose={() => setSelectedPlayer(null)}
          onToggle={() => togglePlayer(selectedPlayer.side, selectedPlayer.player.id)}
        />
      )}

      <section className="reveal panel mt-4">
        <h2 className="font-display text-xl">Cómo usarlo</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-mist">
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ExplorerCrest({
  side,
  active,
  pulse,
  align = "left",
  onOpen,
}: {
  side: ExplorerSide;
  active: boolean;
  pulse: boolean;
  align?: "left" | "right";
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex items-center gap-4 rounded-3xl p-2 text-left transition ${
        align === "right" ? "md:flex-row-reverse md:text-right" : ""
      } ${active ? "bg-white/[0.04]" : "hover:bg-white/[0.03]"}`}
    >
      <span className={`crest-shell ${pulse ? "crest-pop" : ""} ${active ? "crest-active" : ""}`}>
        {side.team.crest ? (
          <img src={side.team.crest} alt={`Escudo de ${side.team.name}`} className="h-16 w-16 object-contain md:h-20 md:w-20" />
        ) : (
          <span className="font-display text-lime">{side.team.tla}</span>
        )}
      </span>
      <span>
        <span className="block font-display text-2xl group-hover:text-lime">{side.team.shortName}</span>
        <span className="block text-sm text-mist">{side.form.points} pts · {side.form.n} partidos</span>
      </span>
    </button>
  );
}

function SquadBoard({
  title,
  side,
  players,
  selectedId,
  onSelect,
  onToggle,
}: {
  title: string;
  side: SideKey;
  players: ExplorerPlayer[];
  selectedId: number | null;
  onSelect: (player: ExplorerPlayer) => void;
  onToggle: (id: number) => void;
}) {
  const groups = useMemo(() => {
    const order = ["Portero", "Defensa", "Centrocampista", "Delantero", "Información no disponible"];
    const map = new Map<string, ExplorerPlayer[]>();
    for (const player of players) {
      const key = player.positionLabel || "Información no disponible";
      map.set(key, [...(map.get(key) || []), player]);
    }
    return [...map.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [players]);

  return (
    <div className="panel">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl">{title}</h2>
        <span className="text-xs text-mist">{side === "home" ? "Local" : "Visitante"}</span>
      </div>
      <p className="mb-3 text-xs text-mist">Clic para estado físico · interruptor para alineación del escenario.</p>
      <div className="max-h-[28rem] space-y-4 overflow-y-auto pr-1">
        {groups.map(([position, list]) => (
          <div key={position}>
            <p className="mb-2 text-[11px] uppercase tracking-[0.16em] text-lime">{position}</p>
            <div className="space-y-1">
              {list.map((player) => (
                <div
                  key={player.id}
                  className={`flex items-center gap-2 rounded-2xl px-2 py-2 transition ${
                    selectedId === player.id ? "bg-lime/10" : "hover:bg-white/5"
                  } ${player.available ? "" : "opacity-55"}`}
                >
                  <button type="button" onClick={() => onSelect(player)} className="min-w-0 flex-1 text-left text-sm">
                    <span className="block truncate">{player.name}</span>
                    <span className="block text-xs text-mist">{player.medicalStatus}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggle(player.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                      player.available ? "bg-white/10 text-white" : "bg-live/20 text-live"
                    }`}
                  >
                    {player.available ? "Disponible" : "Fuera"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PlayerStatus({
  side,
  player,
  onClose,
  onToggle,
}: {
  side: ExplorerSide;
  player: ExplorerPlayer;
  onClose: () => void;
  onToggle: () => void;
}) {
  return (
    <section className="reveal panel mt-4 border-lime/30">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-lime">Estado físico</p>
          <h2 className="font-display text-2xl">{player.name}</h2>
          <p className="text-sm text-mist">
            {player.positionLabel} · {showValue(player.nationality)} · {player.age !== null ? `${player.age} años` : "Edad N/D"}
          </p>
        </div>
        <button onClick={onClose} className="chip">
          Cerrar
        </button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Equipo" value={side.team.shortName} />
        <Metric label="Estado médico" value={player.medicalStatus} />
        <Metric label="En escenario" value={player.available ? "Disponible" : "Fuera"} />
        <Metric label="Partidos 14d" value={side.calendar.matchesLast14Days} />
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist">Reporte médico</p>
          <p className="mt-2 text-sm">{side.medical.note}</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-mist">Lesión</dt><dd>{side.medical.injured}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-mist">Tipo</dt><dd>{side.medical.injuryType}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-mist">Recuperación</dt><dd>{side.medical.recovery}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-mist">Suspensión</dt><dd>{side.medical.suspended}</dd></div>
          </dl>
        </div>
        <div className="rounded-2xl border border-lime/25 bg-lime/5 p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-lime">Estimación de calendario</p>
          <p className="mt-2 text-sm text-mist">{side.calendar.note}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Metric label="14 días" value={side.calendar.matchesLast14Days} />
            <Metric label="30 días" value={side.calendar.matchesLast30Days} />
          </div>
          <button onClick={onToggle} className="mt-4 rounded-full bg-lime px-4 py-2 text-sm font-semibold text-ink">
            {player.available ? "Marcar fuera del escenario" : "Volver a disponible"}
          </button>
        </div>
      </div>
      <p className="mt-3 text-xs text-mist">
        El estado físico individual confirmado no está en football-data.org. Aquí se muestra el parte médico del equipo (si existiera) y la carga de calendario.
      </p>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-white/[0.03] px-3 py-3">
      <p className="font-display text-2xl text-lime">{value}</p>
      <p className="text-xs text-mist">{label}</p>
    </div>
  );
}

function signed(value: number) {
  const formatted = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return value > 0 ? `+${formatted}` : formatted;
}
