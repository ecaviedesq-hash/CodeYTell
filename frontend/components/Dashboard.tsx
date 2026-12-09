"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Bell } from "lucide-react";
import { useFetch } from "@/lib/api";
import { addDays, formatLongDay, todayISO } from "@/lib/format";
import type { CompetitionBrief, DashboardData, Match } from "@/lib/types";
import { useAppState } from "./AppState";
import { MatchList } from "./MatchCard";
import { Empty, ErrorBox, SectionTitle, SkeletonCards } from "./ui";

const FEATURED = ["CL", "PL", "PD", "SA", "BL1", "FL1", "DED", "PPL", "ELC", "BSA"];

export function Dashboard() {
  const params = useSearchParams();
  const router = useRouter();
  const selected = params.get("date") || todayISO();
  const { data, error, loading, reload } = useFetch<DashboardData>(`/api/dashboard?date=${selected}`);
  const catalog = useFetch<{ competitions: CompetitionBrief[] }>("/api/competitions");
  const [competition, setCompetition] = useState("ALL");
  const [teamId, setTeamId] = useState("ALL");
  const { favorites } = useAppState();
  const [alerts, setAlerts] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    setAlerts(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);

  useEffect(() => {
    if (!data) return;
    const delay = data.live.length ? 20000 : selected === todayISO() ? 60000 : 0;
    if (!delay) return;
    const timer = window.setInterval(() => void reload(), delay);
    return () => window.clearInterval(timer);
  }, [data, reload, selected]);

  useEffect(() => {
    if (!data || alerts !== "granted") return;
    const favoriteTeams = new Set(favorites.filter((item) => item.entityType === "team").map((item) => item.entityId));
    const key = "codeytell-scores";
    const previous = JSON.parse(sessionStorage.getItem(key) || "{}") as Record<string, string>;
    const next = { ...previous };
    const pool = [...data.live, ...data.results, ...data.upcoming];
    for (const match of pool) {
      if (!favoriteTeams.has(String(match.home.id)) && !favoriteTeams.has(String(match.away.id))) continue;
      const signature = `${match.score.home}-${match.score.away}-${match.status}`;
      if (previous[match.id] && previous[match.id] !== signature && match.score.home !== null) {
        new Notification("CodeYTell", {
          body: `${match.home.shortName} ${match.score.home}-${match.score.away} ${match.away.shortName}`,
        });
      }
      next[match.id] = signature;
    }
    sessionStorage.setItem(key, JSON.stringify(next));
  }, [alerts, data, favorites]);

  const days = useMemo(() => Array.from({ length: 11 }, (_, index) => addDays(selected, index - 5)), [selected]);
  const teams = useMemo(() => {
    const map = new Map<number, Match["home"]>();
    for (const match of allMatches(data)) map.set(match.home.id, match.home), map.set(match.away.id, match.away);
    return [...map.values()].sort((a, b) => a.shortName.localeCompare(b.shortName, "es"));
  }, [data]);

  const accept = (match: Match) => {
    if (competition !== "ALL" && match.competition?.code !== competition) return false;
    if (teamId !== "ALL" && match.home.id !== Number(teamId) && match.away.id !== Number(teamId)) return false;
    return true;
  };

  const featured = FEATURED.map((code) => catalog.data?.competitions.find((item) => item.code === code)).filter(
    (item): item is CompetitionBrief => Boolean(item),
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-lime">Dashboard</p>
            <h1 className="font-display text-3xl md:text-4xl">Partidos</h1>
            <p className="mt-1 capitalize text-mist">{formatLongDay(selected)} · hora Colombia</p>
          </div>
          {alerts !== "unsupported" && (
            <button
              onClick={() => void Notification.requestPermission().then(setAlerts)}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sm hover:border-lime/40"
            >
              <Bell size={16} />
              {alerts === "granted" ? "Alertas activas" : "Alertas de goles"}
            </button>
          )}
        </div>
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {days.map((day) => {
            const active = day === selected;
            const label = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", weekday: "short", day: "numeric" }).format(
              new Date(`${day}T17:00:00Z`),
            );
            return (
              <button
                key={day}
                onClick={() => router.push(day === todayISO() ? "/" : `/?date=${day}`)}
                className={`chip capitalize ${active ? "chip-active" : ""}`}
              >
                {day === todayISO() ? "Hoy" : label}
              </button>
            );
          })}
        </div>
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          <button onClick={() => setCompetition("ALL")} className={`chip ${competition === "ALL" ? "chip-active" : ""}`}>
            Todas
          </button>
          {(data?.competitions || []).map((item) => (
            <button
              key={item.code}
              onClick={() => setCompetition(item.code)}
              className={`chip ${competition === item.code ? "chip-active" : ""}`}
            >
              {item.name}
            </button>
          ))}
        </div>
        <label className="mb-6 flex items-center gap-3 text-sm text-mist">
          Equipo
          <select
            value={teamId}
            onChange={(event) => setTeamId(event.target.value)}
            className="rounded-xl border border-white/10 bg-panel px-3 py-2 text-white outline-none"
          >
            <option value="ALL">Todos</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </label>
        {loading && !data && <SkeletonCards />}
        {error && <ErrorBox message={error} onRetry={() => void reload()} />}
        {data && (
          <div className="space-y-8">
            <p className="text-sm text-mist">
              {data.live.length ? `${data.live.length} en vivo ahora.` : "Sin partidos en vivo en este momento."} Datos de football-data.org.
            </p>
            <MatchSection title="En vivo" matches={data.live.filter(accept)} />
            <MatchSection title="Próximos encuentros" matches={data.upcoming.filter(accept)} />
            <MatchSection title="Resultados del día" matches={data.results.filter(accept)} />
            <MatchSection title="Resultados recientes" matches={data.recent.filter(accept)} hint="Día anterior" />
            <MatchSection title="Siguiente jornada" matches={data.nextDay.filter(accept)} />
            <MatchSection title="Aplazados y cancelados" matches={data.other.filter(accept)} />
            {!allMatches(data).some(accept) && (
              <Empty title="No hay partidos para este filtro" text="Prueba otra fecha, otra competición o quita el filtro de equipo." />
            )}
          </div>
        )}
      </div>
      <aside className="space-y-4">
        <div className="panel">
          <SectionTitle eyebrow="Destacadas" title="Competiciones" />
          <div className="space-y-2">
            {featured.map((item) => {
              const count = data?.competitions.find((competitionItem) => competitionItem.code === item.code)?.matches;
              return (
                <Link key={item.code} href={`/competicion/${item.code}`} className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-white/5">
                  {item.emblem && <img src={item.emblem} alt="" className="h-6 w-6 object-contain" />}
                  <span className="min-w-0 flex-1 truncate text-sm">{item.name}</span>
                  {count ? <span className="text-xs text-lime">{count}</span> : null}
                </Link>
              );
            })}
          </div>
        </div>
        <div className="panel">
          <SectionTitle title="Favoritos" />
          {favorites.length === 0 && <p className="text-sm text-mist">Marca un equipo o un jugador para seguirlo aquí.</p>}
          <div className="space-y-2">
            {favorites.slice(0, 6).map((item) => (
              <Link
                key={`${item.entityType}-${item.entityId}`}
                href={item.entityType === "team" ? `/equipo/${item.entityId}` : `/jugador/${item.entityId}`}
                className="flex items-center gap-3 rounded-2xl px-2 py-2 text-sm hover:bg-white/5"
              >
                {item.crest && <img src={item.crest} alt="" className="h-5 w-5 object-contain" />}
                <span className="truncate">{item.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

function allMatches(data: DashboardData | null) {
  if (!data) return [];
  return [...data.live, ...data.upcoming, ...data.results, ...data.recent, ...data.nextDay, ...data.other];
}

function MatchSection({ title, matches, hint }: { title: string; matches: Match[]; hint?: string }) {
  if (!matches.length) return null;
  return (
    <section>
      <SectionTitle title={title} hint={hint || `${matches.length}`} />
      <MatchList matches={matches} />
    </section>
  );
}
