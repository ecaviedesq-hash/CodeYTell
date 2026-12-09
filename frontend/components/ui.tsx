"use client";

import Link from "next/link";
import { useState } from "react";
import type { TeamBrief } from "@/lib/types";

export function Crest({
  team,
  size = 44,
  linked = false,
}: {
  team: TeamBrief;
  size?: number;
  linked?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const visual =
    failed || !team.crest ? (
      <span className="font-display text-[11px] font-semibold text-lime">{team.tla}</span>
    ) : (
      <img
        src={team.crest}
        alt={`Escudo de ${team.name}`}
        className="h-full w-full object-contain"
        onError={() => setFailed(true)}
      />
    );
  const box = (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-white/[0.04] p-1.5"
      style={{ width: size, height: size }}
    >
      {visual}
    </span>
  );
  if (!linked) return box;
  return (
    <Link
      href={`/equipo/${team.id}`}
      onClick={(event) => event.stopPropagation()}
      className="rounded-full outline-none ring-lime/0 transition hover:bg-lime/10 focus-visible:ring-2"
      title={`Ver perfil de ${team.name}`}
    >
      {box}
    </Link>
  );
}

export function StatusPill({ live, label }: { live: boolean; label: string }) {
  if (live) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-live/15 px-2.5 py-1 text-xs font-semibold text-live">
        <span className="live-dot h-1.5 w-1.5 rounded-full bg-live" />
        {label}
      </span>
    );
  }
  const upcoming = label === "Próximo";
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
        upcoming ? "bg-lime/15 text-lime" : "bg-white/5 text-mist"
      }`}
    >
      {label}
    </span>
  );
}

const FORM_STYLE: Record<string, string> = {
  W: "bg-lime text-ink",
  D: "bg-white/15 text-white",
  L: "bg-live text-white",
};

export function FormPills({ form }: { form?: string[] }) {
  if (!form?.length) return <span className="text-sm text-mist">Información no disponible</span>;
  return (
    <span className="flex gap-1">
      {form.slice(0, 5).map((item, index) => (
        <span
          key={`${item}-${index}`}
          className={`grid h-6 w-6 place-items-center rounded-md text-[11px] font-bold ${FORM_STYLE[item] || "bg-white/10"}`}
        >
          {item}
        </span>
      ))}
    </span>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-3xl border border-live/30 bg-live/10 p-5 text-sm">
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink">
          Reintentar
        </button>
      )}
    </div>
  );
}

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-white/15 px-5 py-8 text-center">
      <p className="font-display text-lg">{title}</p>
      <p className="mt-1 text-sm text-mist">{text}</p>
    </div>
  );
}

export function SkeletonCards() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((item) => (
        <div key={item} className="h-28 animate-pulse rounded-3xl bg-white/5" />
      ))}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, hint }: { eyebrow?: string; title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="text-[11px] uppercase tracking-[0.18em] text-lime">{eyebrow}</p>}
        <h2 className="font-display text-xl">{title}</h2>
      </div>
      {hint && <p className="text-xs text-mist">{hint}</p>}
    </div>
  );
}
