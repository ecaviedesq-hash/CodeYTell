"use client";

import Link from "next/link";
import { useAppState } from "./AppState";
import { Empty } from "./ui";

export function FavoritesView() {
  const { favorites, history, toggleFavorite } = useAppState();
  const teams = favorites.filter((item) => item.entityType === "team");
  const players = favorites.filter((item) => item.entityType === "player");

  return (
    <div className="mx-auto max-w-4xl">
      <p className="text-[11px] uppercase tracking-[0.18em] text-lime">Seguimiento</p>
      <h1 className="font-display text-4xl">Favoritos</h1>
      {favorites.length === 0 && (
        <div className="mt-6">
          <Empty title="Todavía no sigues a nadie" text="Abre un equipo o un jugador y márcalo como favorito." />
        </div>
      )}
      <Group title="Equipos" empty="Sin equipos favoritos.">
        {teams.map((item) => (
          <article key={item.entityId} className="panel flex items-center justify-between gap-3 py-3">
            <Link href={`/equipo/${item.entityId}`} className="flex min-w-0 items-center gap-3">
              {item.crest && <img src={item.crest} alt="" className="h-8 w-8 object-contain" />}
              <span className="truncate">{item.name}</span>
            </Link>
            <button onClick={() => void toggleFavorite(item)} className="text-sm text-mist hover:text-white">
              Quitar
            </button>
          </article>
        ))}
      </Group>
      <Group title="Jugadores" empty="Sin jugadores favoritos.">
        {players.map((item) => (
          <article key={item.entityId} className="panel flex items-center justify-between gap-3 py-3">
            <Link href={`/jugador/${item.entityId}${item.meta.teamId ? `?team=${item.meta.teamId}` : ""}`} className="truncate">
              {item.name}
            </Link>
            <button onClick={() => void toggleFavorite(item)} className="text-sm text-mist hover:text-white">
              Quitar
            </button>
          </article>
        ))}
      </Group>
      <section className="mt-8">
        <h2 className="mb-3 font-display text-xl">Historial consultado</h2>
        {history.length === 0 && <p className="text-sm text-mist">Los partidos, equipos y jugadores que abras aparecerán aquí.</p>}
        <div className="space-y-2">
          {history.map((item) => (
            <Link key={`${item.href}-${item.viewedAt}`} href={item.href} className="panel block py-3 text-sm hover:border-lime/30">
              {item.title}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function Group({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="mt-6">
      <h2 className="mb-3 font-display text-xl">{title}</h2>
      {children.length === 0 ? <p className="text-sm text-mist">{empty}</p> : <div className="space-y-2">{children}</div>}
    </section>
  );
}
