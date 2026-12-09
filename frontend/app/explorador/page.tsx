"use client";

import Link from "next/link";
import { useFetch } from "@/lib/api";
import { todayISO } from "@/lib/format";
import type { DashboardData } from "@/lib/types";
import { MatchList } from "@/components/MatchCard";
import { Empty, ErrorBox, SkeletonCards } from "@/components/ui";

export default function Page() {
  const { data, error, loading, reload } = useFetch<DashboardData>(`/api/dashboard?date=${todayISO()}`);
  const matches = data ? [...data.live, ...data.upcoming, ...data.results] : [];

  return (
    <div className="mx-auto max-w-5xl">
      <p className="text-[11px] uppercase tracking-[0.18em] text-lime">Match Explorer</p>
      <h1 className="font-display text-4xl">Elige un partido</h1>
      <p className="mt-2 max-w-2xl text-sm text-mist">
        Abre cualquier encuentro para explorar escudos, forma de 5/10/20 partidos, estado físico y escenarios de alineación.
      </p>
      {loading && !data && (
        <div className="mt-6">
          <SkeletonCards />
        </div>
      )}
      {error && (
        <div className="mt-6">
          <ErrorBox message={error} onRetry={() => void reload()} />
        </div>
      )}
      {data && matches.length === 0 && (
        <div className="mt-6">
          <Empty title="No hay partidos hoy" text="Vuelve al panel y elige otra fecha, o abre un partido desde su página de análisis." />
        </div>
      )}
      {matches.length > 0 && (
        <div className="mt-6 space-y-3">
          {matches.map((match) => (
            <div key={match.id} className="relative">
              <MatchList matches={[match]} />
              <Link
                href={`/explorador/${match.id}`}
                className="absolute bottom-4 right-4 z-30 rounded-full bg-lime px-3 py-1.5 text-xs font-semibold text-ink"
              >
                Explorar
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
