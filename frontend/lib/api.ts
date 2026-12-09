"use client";

import { useCallback, useEffect, useState } from "react";
import { applyExplorerScenario } from "./scenario";
import type { HistoryItem, MatchExplorerData } from "./types";

const CLIENT_KEY = "pelototal-client";
const FAVORITES_KEY = "pelototal-favorites";
const HISTORY_KEY = "pelototal-history";

export const isStaticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

function asset(path: string) {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");
  return `${base}${path}`;
}

export function clientId() {
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

function localFavorites() {
  try {
    return JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
  } catch {
    return [];
  }
}

function localHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

async function readStatic<T>(filePath: string): Promise<T> {
  const response = await fetch(asset(`/static-api${filePath}`), { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Información no disponible en el snapshot estático.");
  }
  return response.json() as Promise<T>;
}

async function staticApi<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || "GET").toUpperCase();
  const url = new URL(path, "https://pelototal.local");
  const pathname = url.pathname;

  if (pathname === "/api/health") return readStatic<T>("/health.json");
  if (pathname === "/api/dashboard") return readStatic<T>("/dashboard.json");
  if (pathname === "/api/competitions") return readStatic<T>("/competitions.json");
  if (pathname === "/api/search") {
    return { query: url.searchParams.get("q") || "", results: [] } as T;
  }
  if (pathname === "/api/favorites") {
    if (method === "GET") return { favorites: localFavorites(), storage: "browser" } as T;
    if (method === "POST") {
      const body = JSON.parse(String(init?.body || "{}"));
      const next = [...localFavorites().filter((item: { entityType: string; entityId: string }) => !(item.entityType === body.entityType && item.entityId === body.entityId)), body];
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      return { ok: true } as T;
    }
  }
  if (pathname.startsWith("/api/favorites/") && method === "DELETE") {
    const [, , , entityType, entityId] = pathname.split("/");
    const next = localFavorites().filter((item: { entityType: string; entityId: string }) => !(item.entityType === entityType && item.entityId === entityId));
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    return { ok: true } as T;
  }
  if (pathname === "/api/history") {
    if (method === "GET") return { history: localHistory() } as T;
    if (method === "POST") {
      const body = JSON.parse(String(init?.body || "{}")) as HistoryItem;
      const next = [body, ...localHistory().filter((item: HistoryItem) => !(item.entityType === body.entityType && item.entityId === body.entityId))].slice(0, 20);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      return { ok: true } as T;
    }
  }

  const match = pathname.match(/^\/api\/matches\/(\d+)(?:\/(prediction|explorer|h2h))?$/);
  if (match) {
    const id = match[1];
    const kind = match[2];
    if (!kind) return readStatic<T>(`/matches/${id}.json`);
    if (kind === "prediction") return readStatic<T>(`/matches/${id}/prediction.json`);
    if (kind === "h2h") return readStatic<T>(`/matches/${id}/h2h.json`);
    if (kind === "explorer") {
      let windowSize = 10;
      let unavailableHome: number[] = [];
      let unavailableAway: number[] = [];
      if (method === "POST" && init?.body) {
        const body = JSON.parse(String(init.body));
        windowSize = body.window <= 5 ? 5 : body.window <= 10 ? 10 : 20;
        unavailableHome = body.unavailableHome || [];
        unavailableAway = body.unavailableAway || [];
      } else {
        windowSize = Number(url.searchParams.get("window") || 10);
        windowSize = windowSize <= 5 ? 5 : windowSize <= 10 ? 10 : 20;
      }
      const base = await readStatic<MatchExplorerData>(`/matches/${id}/explorer-${windowSize}.json`);
      try {
        const prediction = await readStatic<{
          available?: boolean;
          probabilities?: { home: number; draw: number; away: number };
          lambdas?: { home: number; away: number };
          confidence?: string;
          overUnder?: { line: number; over: number; under: number };
          scorelines?: { home: number; away: number; probability: number }[];
          analysis?: string[];
        }>(`/matches/${id}/prediction-${windowSize}.json`);
        if (prediction.available && prediction.probabilities && prediction.lambdas) {
          base.window = windowSize;
          base.baseline = {
            available: true,
            probabilities: prediction.probabilities,
            lambdas: prediction.lambdas,
            confidence: prediction.confidence,
          };
          base.scenario = {
            ...base.scenario,
            available: true,
            probabilities: prediction.probabilities,
            lambdas: prediction.lambdas,
            overUnder: prediction.overUnder,
            scorelines: prediction.scorelines,
            confidence: prediction.confidence,
            analysis: prediction.analysis || base.scenario.analysis || [],
          };
          if (windowSize !== 10) {
            base.home = {
              ...base.home,
              recentMatches: base.home.recentMatches.slice(0, windowSize),
              form: { ...base.home.form, n: Math.min(base.home.form.n, windowSize) },
            };
            base.away = {
              ...base.away,
              recentMatches: base.away.recentMatches.slice(0, windowSize),
              form: { ...base.away.form, n: Math.min(base.away.form.n, windowSize) },
            };
          }
        }
      } catch {
        // Si falta prediction-{window}, se usa el explorer exportado.
      }
      return applyExplorerScenario(base, unavailableHome, unavailableAway) as T;
    }
  }

  const team = pathname.match(/^\/api\/teams\/(\d+)(?:\/(availability))?$/);
  if (team) {
    const id = team[1];
    if (team[2] === "availability") return readStatic<T>(`/teams/${id}/availability.json`);
    return readStatic<T>(`/teams/${id}.json`);
  }

  const player = pathname.match(/^\/api\/players\/(\d+)$/);
  if (player) return readStatic<T>(`/players/${player[1]}.json`);

  const competition = pathname.match(/^\/api\/competitions\/([^/]+)$/);
  if (competition) return readStatic<T>(`/competitions/${competition[1]}.json`);

  throw new Error("Información no disponible en el snapshot estático.");
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (isStaticExport) {
    return staticApi<T>(path, init);
  }

  const response = await fetch(`/backend${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-Client-Id": clientId(),
      ...(init?.headers || {}),
    },
  });
  if (!response.ok) {
    let detail = "No se pudo completar la consulta.";
    try {
      const body = await response.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      detail = "No se pudo completar la consulta.";
    }
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}

export function useFetch<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const json = await api<T>(path);
      setData(json);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo completar la consulta.");
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    setLoading(Boolean(path));
    void reload();
  }, [reload, path]);

  return { data, error, loading, reload };
}

export async function remember(item: HistoryItem) {
  try {
    await api("/api/history", { method: "POST", body: JSON.stringify(item) });
    window.dispatchEvent(new Event("pelototal-history"));
  } catch {
    // El historial no debe bloquear la navegación.
  }
}
