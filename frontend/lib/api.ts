"use client";

import { useCallback, useEffect, useState } from "react";
import type { HistoryItem } from "./types";

const CLIENT_KEY = "codeytell-client";

export function clientId() {
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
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
      setError(null);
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
    window.dispatchEvent(new Event("codeytell-history"));
  } catch {
    // El historial no debe bloquear la navegación.
  }
}
