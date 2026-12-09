"""Exporta snapshots JSON para servir Pelototal en GitHub Pages (sin API en vivo)."""

from __future__ import annotations

import asyncio
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.cache import DiskCache  # noqa: E402
from app.config import (  # noqa: E402
    CACHE_DIR,
    FOOTBALL_API_BASE,
    FOOTBALL_API_TOKEN,
    INDEX_PATH,
    STORE_PATH,
    SUPABASE_KEY,
    SUPABASE_URL,
    TIMEZONE,
)
from app.football import FootballClient, NotFoundError, UpstreamError  # noqa: E402
from app.index import SearchIndex  # noqa: E402
from app.service import FootballService  # noqa: E402
from app.store import Store  # noqa: E402
from zoneinfo import ZoneInfo  # noqa: E402

OUT = ROOT / "frontend" / "public" / "static-api"


def write(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"  wrote {path.relative_to(ROOT)}", flush=True)


async def main() -> None:
    if not FOOTBALL_API_TOKEN:
        raise SystemExit("Falta FOOTBALL_API_TOKEN para exportar datos.")

    OUT.mkdir(parents=True, exist_ok=True)
    cache = DiskCache(CACHE_DIR)
    client = FootballClient(FOOTBALL_API_BASE, FOOTBALL_API_TOKEN, cache)
    # Sin Supabase remoto en el export: favoritos viven en el navegador.
    store = Store(STORE_PATH, "", "")
    service = FootballService(client, SearchIndex(INDEX_PATH))
    await client.start()
    await store.init()

    today = datetime.now(ZoneInfo(TIMEZONE)).date().isoformat()
    match_ids: set[int] = set()
    team_ids: set[int] = set()
    player_ids: set[int] = set()
    competition_codes: set[str] = set()

    try:
        print("dashboard…", flush=True)
        dashboard = await service.dashboard(today)
        write(OUT / "dashboard.json", dashboard)
        for bucket in ("live", "upcoming", "results"):
            for match in dashboard.get(bucket) or []:
                match_ids.add(int(match["id"]))
                if match.get("home"):
                    team_ids.add(int(match["home"]["id"]))
                if match.get("away"):
                    team_ids.add(int(match["away"]["id"]))
                code = (match.get("competition") or {}).get("code")
                if code:
                    competition_codes.add(code)

        # Limitar para respetar el rate limit gratuito de football-data.org.
        ordered_matches = sorted(match_ids)[:18]
        print(f"partidos a exportar: {len(ordered_matches)}", flush=True)

        for match_id in ordered_matches:
            print(f"match {match_id}", flush=True)
            try:
                detail = await service.match(match_id)
                write(OUT / "matches" / f"{match_id}.json", detail)
                if detail.get("home"):
                    team_ids.add(int(detail["home"]["id"]))
                if detail.get("away"):
                    team_ids.add(int(detail["away"]["id"]))
            except (NotFoundError, UpstreamError) as error:
                write(OUT / "matches" / f"{match_id}.json", {"error": str(error)})
                continue

            for window in (5, 10, 20):
                try:
                    prediction = await service.prediction(match_id, window=window)
                    write(OUT / "matches" / str(match_id) / f"prediction-{window}.json", prediction)
                    if window == 10:
                        write(OUT / "matches" / str(match_id) / "prediction.json", prediction)
                except (NotFoundError, UpstreamError) as error:
                    write(
                        OUT / "matches" / str(match_id) / f"prediction-{window}.json",
                        {"available": False, "reason": str(error), "analysis": []},
                    )

            try:
                explorer = await service.explorer(match_id, window=10)
                write(OUT / "matches" / str(match_id) / "explorer-10.json", explorer)
                # 5 y 20 reutilizan plantilla; el cliente ajusta forma/probabilidades.
                for window in (5, 20):
                    slim = dict(explorer)
                    slim["window"] = window
                    write(OUT / "matches" / str(match_id) / f"explorer-{window}.json", slim)
            except (NotFoundError, UpstreamError) as error:
                write(OUT / "matches" / str(match_id) / "explorer-10.json", {"error": str(error)})

        ordered_teams = sorted(team_ids)
        print(f"equipos: {len(ordered_teams)}", flush=True)
        for team_id in ordered_teams:
            print(f"team {team_id}", flush=True)
            try:
                team = await service.team(team_id)
                write(OUT / "teams" / f"{team_id}.json", team)
                for player in team.get("squad") or []:
                    player_ids.add(int(player["id"]))
                    write(
                        OUT / "players" / f"{player['id']}.json",
                        {
                            **player,
                            "team": {
                                "id": team["id"],
                                "name": team["name"],
                                "shortName": team["shortName"],
                                "tla": team["tla"],
                                "crest": team["crest"],
                            },
                            "medical": {
                                "injured": "Información no disponible",
                                "injuryType": "Información no disponible",
                                "recovery": "Información no disponible",
                                "suspended": "Información no disponible",
                                "doubtful": "Información no disponible",
                                "minutes": "Información no disponible",
                                "note": "Snapshot estático. football-data.org no publica partes médicos.",
                            },
                            "calendar": team.get("form") and {
                                "kind": "estimacion",
                                "note": "Ver perfil del equipo para la carga de calendario.",
                            },
                        },
                    )
                write(
                    OUT / "teams" / str(team_id) / "availability.json",
                    {
                        "team": {
                            "id": team["id"],
                            "name": team["name"],
                            "shortName": team["shortName"],
                            "crest": team["crest"],
                        },
                        "medical": {
                            "injured": "Información no disponible",
                            "note": "Snapshot estático sin parte médico confirmado.",
                        },
                        "calendar": {"kind": "estimacion", "note": "Información no disponible en el snapshot."},
                        "squad": team.get("squad") or [],
                    },
                )
            except (NotFoundError, UpstreamError) as error:
                write(OUT / "teams" / f"{team_id}.json", {"error": str(error)})

        print("competiciones…", flush=True)
        try:
            competitions = await service.competitions()
            write(OUT / "competitions.json", {"competitions": competitions, "source": "football-data.org"})
            for item in competitions[:8]:
                code = item.get("code")
                if not code:
                    continue
                competition_codes.add(code)
                try:
                    competition = await service.competition(code)
                    write(OUT / "competitions" / f"{code}.json", competition)
                except (NotFoundError, UpstreamError) as error:
                    write(OUT / "competitions" / f"{code}.json", {"error": str(error)})
        except (NotFoundError, UpstreamError) as error:
            write(OUT / "competitions.json", {"competitions": [], "error": str(error)})

        write(
            OUT / "health.json",
            {
                "ok": True,
                "app": "Pelototal",
                "mode": "static-github-pages",
                "footballConfigured": True,
                "dataSource": "football-data.org (snapshot)",
                "exportedAt": datetime.now(ZoneInfo(TIMEZONE)).isoformat(),
                "timezone": TIMEZONE,
            },
        )
        write(
            OUT / "manifest.json",
            {
                "exportedAt": datetime.now(ZoneInfo(TIMEZONE)).isoformat(),
                "date": today,
                "matchIds": ordered_matches,
                "teamIds": ordered_teams,
                "playerIds": sorted(player_ids),
                "competitionCodes": sorted(competition_codes),
                "note": "Snapshot estático para GitHub Pages. No hay API en vivo.",
            },
        )
        write(OUT / "favorites.json", {"favorites": []})
        write(OUT / "history.json", {"history": []})
        write(OUT / "search.json", {"query": "", "results": []})
        print(f"OK {len(ordered_matches)} partidos, {len(ordered_teams)} equipos -> {OUT}", flush=True)
    finally:
        await client.close()
        await store.close()


if __name__ == "__main__":
    asyncio.run(main())
