"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, Compass, Heart, LayoutDashboard, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { CompetitionBrief, SearchResponse } from "@/lib/types";
import { AppState, useAppState } from "./AppState";

const NAV = [
  { href: "/", label: "Inicio", icon: LayoutDashboard },
  { href: "/explorador", label: "Explorer", icon: Compass },
  { href: "/lesiones", label: "Lesiones", icon: Activity },
  { href: "/favoritos", label: "Favoritos", icon: Heart },
];

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <AppState>
      <ShellFrame>{children}</ShellFrame>
    </AppState>
  );
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { history } = useAppState();
  const [competitions, setCompetitions] = useState<CompetitionBrief[]>([]);

  useEffect(() => {
    void api<{ competitions: CompetitionBrief[] }>("/api/competitions")
      .then((data) => setCompetitions(data.competitions))
      .catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-hidden border-r border-white/5 bg-ink px-4 py-5 md:flex">
        <Logo />
        <nav className="mt-8 space-y-1">
          {NAV.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`)}
            />
          ))}
        </nav>
        <p className="mb-2 mt-8 px-2 text-[11px] uppercase tracking-[0.16em] text-mist">Competiciones</p>
        <div className="space-y-1 overflow-y-auto pr-1">
          {competitions.map((competition) => (
            <Link
              key={competition.code}
              href={`/competicion/${competition.code}`}
              className={`block truncate rounded-xl px-3 py-2 text-sm transition hover:bg-white/5 ${
                pathname === `/competicion/${competition.code}` ? "bg-white/5 text-lime" : "text-mist"
              }`}
            >
              {competition.name}
            </Link>
          ))}
        </div>
        <div className="mt-auto pt-4">
          <p className="px-2 text-[11px] uppercase tracking-[0.16em] text-mist">Consultados</p>
          <div className="mt-2 space-y-1">
            {history.slice(0, 5).map((item) => (
              <Link key={item.href} href={item.href} className="block min-w-0 truncate rounded-xl px-3 py-1.5 text-sm text-mist hover:bg-white/5 hover:text-white">
                {item.title}
              </Link>
            ))}
            {history.length === 0 && <p className="px-3 text-xs text-mist">Todavía no hay historial.</p>}
          </div>
        </div>
      </aside>
      <div className="md:pl-64">
        <header className="sticky top-0 z-30 border-b border-white/5 bg-ink/80 px-4 py-3 backdrop-blur-xl md:px-8">
          <div className="mb-3 md:hidden">
            <Logo />
          </div>
          <SearchBox />
        </header>
        <main className="rise px-4 py-6 pb-24 md:px-8">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-white/10 bg-ink px-2 py-2 md:hidden">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-[11px] ${
              item.href === "/"
                ? pathname === "/"
                  ? "text-lime"
                  : "text-mist"
                : pathname === item.href || pathname.startsWith(`${item.href}/`)
                  ? "text-lime"
                  : "text-mist"
            }`}
          >
            <item.icon size={18} />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3 px-1">
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-lime text-ink shadow-[0_0_24px_rgba(198,241,53,0.28)]">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden>
          <path d="M6 22c4-8 8-12 20-14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="24" cy="8" r="2.2" fill="currentColor" />
        </svg>
      </span>
      <span>
        <span className="block font-display text-lg leading-none">Pelototal</span>
        <span className="mt-1 block text-[11px] uppercase tracking-[0.16em] text-mist">Análisis de fútbol</span>
      </span>
    </Link>
  );
}

function NavLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition ${
        active ? "bg-lime text-ink" : "text-mist hover:bg-white/5 hover:text-white"
      }`}
    >
      <Icon size={18} />
      {label}
    </Link>
  );
}

function SearchBox() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults(null);
      return;
    }
    const handle = window.setTimeout(() => {
      void api<SearchResponse>(`/api/search?q=${encodeURIComponent(query.trim())}`)
        .then(setResults)
        .catch(() => setResults(null));
    }, 220);
    return () => window.clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("global-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  const empty =
    results &&
    results.teams.length === 0 &&
    results.players.length === 0 &&
    results.competitions.length === 0;

  return (
    <div className="relative">
      <label className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 focus-within:border-lime/50">
        <Search size={16} className="text-mist" />
        <input
          id="global-search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Buscar equipos, jugadores o competiciones"
          className="w-full bg-transparent text-sm outline-none placeholder:text-mist"
        />
        <span className="hidden text-[11px] text-mist sm:inline">Ctrl K</span>
      </label>
      {open && query.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-96 overflow-auto rounded-3xl border border-white/10 bg-panel p-2 shadow-card">
          {results?.competitions.map((item) => (
            <button key={item.code} onClick={() => go(`/competicion/${item.code}`)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm hover:bg-white/5">
              {item.emblem && <img src={item.emblem} alt="" className="h-5 w-5 object-contain" />}
              <span>{item.name}</span>
              <span className="ml-auto text-xs text-mist">Competición</span>
            </button>
          ))}
          {results?.teams.map((item) => (
            <button key={item.id} onClick={() => go(`/equipo/${item.id}`)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm hover:bg-white/5">
              {item.crest && <img src={item.crest} alt="" className="h-5 w-5 object-contain" />}
              <span>{item.name}</span>
              <span className="ml-auto text-xs text-mist">Equipo</span>
            </button>
          ))}
          {results?.players.map((item) => (
            <button
              key={item.id}
              onClick={() => go(`/jugador/${item.id}${item.team?.id ? `?team=${item.team.id}` : ""}`)}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm hover:bg-white/5"
            >
              <span>{item.name}</span>
              <span className="ml-auto text-xs text-mist">{item.team?.shortName || "Jugador"}</span>
            </button>
          ))}
          {empty && (
            <p className="px-3 py-4 text-sm text-mist">
              Sin coincidencias. Los jugadores aparecen al abrir la plantilla de su equipo o entre los goleadores de una competición.
            </p>
          )}
          {!results && <p className="px-3 py-4 text-sm text-mist">Buscando…</p>}
        </div>
      )}
    </div>
  );
}
