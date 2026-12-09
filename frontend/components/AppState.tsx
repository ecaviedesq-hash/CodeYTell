"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { Favorite, HistoryItem } from "@/lib/types";

type AppStateValue = {
  favorites: Favorite[];
  history: HistoryItem[];
  has: (type: Favorite["entityType"], id: number | string) => boolean;
  toggleFavorite: (item: Favorite) => Promise<void>;
  refreshHistory: () => Promise<void>;
};

const AppStateContext = createContext<AppStateValue | null>(null);

export function AppState({ children }: { children: React.ReactNode }) {
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const refreshFavorites = useCallback(async () => {
    const data = await api<{ favorites: Favorite[] }>("/api/favorites");
    setFavorites(data.favorites);
  }, []);

  const refreshHistory = useCallback(async () => {
    const data = await api<{ history: HistoryItem[] }>("/api/history");
    setHistory(data.history);
  }, []);

  useEffect(() => {
    void refreshFavorites().catch(() => undefined);
    void refreshHistory().catch(() => undefined);
    const onHistory = () => void refreshHistory().catch(() => undefined);
    window.addEventListener("Pelototal-history", onHistory);
    return () => window.removeEventListener("Pelototal-history", onHistory);
  }, [refreshFavorites, refreshHistory]);

  const has = useCallback(
    (type: Favorite["entityType"], id: number | string) =>
      favorites.some((item) => item.entityType === type && item.entityId === String(id)),
    [favorites],
  );

  const toggleFavorite = useCallback(
    async (item: Favorite) => {
      const exists = favorites.some(
        (current) => current.entityType === item.entityType && current.entityId === item.entityId,
      );
      setFavorites((current) =>
        exists
          ? current.filter((favorite) => !(favorite.entityType === item.entityType && favorite.entityId === item.entityId))
          : [item, ...current],
      );
      try {
        if (exists) {
          await api(`/api/favorites/${item.entityType}/${item.entityId}`, { method: "DELETE" });
        } else {
          await api("/api/favorites", { method: "POST", body: JSON.stringify(item) });
        }
      } catch {
        await refreshFavorites().catch(() => undefined);
      }
    },
    [favorites, refreshFavorites],
  );

  const value = useMemo(
    () => ({ favorites, history, has, toggleFavorite, refreshHistory }),
    [favorites, history, has, toggleFavorite, refreshHistory],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const value = useContext(AppStateContext);
  if (!value) throw new Error("useAppState debe usarse dentro de AppState");
  return value;
}

export function FavoriteButton({
  entityType,
  entityId,
  name,
  crest,
  teamId,
}: {
  entityType: Favorite["entityType"];
  entityId: number | string;
  name: string;
  crest: string | null;
  teamId?: number;
}) {
  const { has, toggleFavorite } = useAppState();
  const active = has(entityType, entityId);
  return (
    <button
      onClick={() =>
        void toggleFavorite({
          entityType,
          entityId: String(entityId),
          name,
          crest,
          meta: teamId ? { teamId } : {},
        })
      }
      className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
        active ? "bg-lime text-ink" : "border border-white/15 hover:border-lime/50"
      }`}
    >
      {active ? "En favoritos" : "Marcar favorito"}
    </button>
  );
}
