from __future__ import annotations

import asyncio
import logging
import os
import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import httpx

from .config import OPENAI_API_KEY, TIMEZONE
from .football import FootballClient, NotFoundError, UpstreamError
from .index import SearchIndex
from .model import build_prediction, lineup_factors, summarize
from .normalize import (
    FINISHED,
    UPCOMING,
    build_h2h,
    competition_brief,
    empty_match_stats,
    find_row,
    map_player,
    derived_record,
    normalize_match,
    parse_utc,
    season_comparison,
    season_goal_rows,
    tables_from_standings,
    team_brief,
    team_result_rows,
)

logger = logging.getLogger("Pelototal.service")
TZ = ZoneInfo(TIMEZONE)
NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)?")


class FootballService:
    def __init__(self, client: FootballClient, index: SearchIndex) -> None:
        self.client = client
        self.index = index

    async def warm(self) -> None:
        await asyncio.sleep(8)
        try:
            competitions = await self.competitions()
        except (NotFoundError, UpstreamError):
            logger.exception("No se pudo preparar el índice de competiciones")
            return
        for competition in competitions:
            code = competition.get("code")
            if not code:
                continue
            try:
                await self.standings(code)
            except (NotFoundError, UpstreamError):
                logger.info("Clasificación no disponible para %s", code)

    async def competitions(self) -> list[dict]:
        payload = await self.client.get("competitions", ttl=24 * 3600)
        items = []
        for competition in payload.get("competitions") or []:
            brief = competition_brief(competition)
            if not brief or not brief.get("code"):
                continue
            brief["area"] = (competition.get("area") or {}).get("name")
            brief["type"] = competition.get("type")
            self.index.add_competition(brief)
            items.append(brief)
        self.index.save()
        return items

    async def standings(self, code: str) -> dict:
        code = code.upper()
        payload = await self.client.get(f"competitions/{code}/standings", ttl=3 * 3600)
        tables = tables_from_standings(payload)
        area = (payload.get("area") or {}).get("name")
        for rows in tables.values():
            for row in rows:
                self.index.add_team(row.get("team"), area)
        competition = competition_brief(payload.get("competition")) or {"code": code, "name": code, "emblem": None}
        self.index.add_competition(competition)
        self.index.save()
        return {"competition": competition, "season": payload.get("season"), "tables": tables, "source": "football-data.org"}

    async def dashboard(self, day: str) -> dict:
        selected = datetime.fromisoformat(day).date()
        today = datetime.now(TZ).date()
        ttl = 45 if abs((selected - today).days) <= 1 else 10 * 60
        payload = await self.client.get(
            "matches",
            {
                "dateFrom": (selected - timedelta(days=1)).isoformat(),
                "dateTo": (selected + timedelta(days=1)).isoformat(),
            },
            ttl=ttl,
        )
        cards = []
        for match in payload.get("matches") or []:
            card = normalize_match(match)
            if not card.get("home") or not card.get("away"):
                continue
            cards.append(card)
            self.index.add_team(card["home"])
            self.index.add_team(card["away"])
            self.index.add_competition(card.get("competition"))
        self.index.save()

        def on(target) -> list[dict]:
            iso = target.isoformat()
            found = [card for card in cards if card.get("localDate") == iso]
            found.sort(key=lambda card: card.get("utcDate") or "")
            return found

        selected_cards = on(selected)
        previous_cards = on(selected - timedelta(days=1))
        next_cards = on(selected + timedelta(days=1))
        live = [card for card in cards if card["live"]]
        live.sort(key=lambda card: card.get("utcDate") or "")
        counts: dict[str, dict] = {}
        for card in selected_cards:
            competition = card.get("competition") or {}
            code = competition.get("code")
            if not code:
                continue
            bucket = counts.setdefault(code, {**competition, "matches": 0})
            bucket["matches"] += 1
        return {
            "date": day,
            "timezone": TIMEZONE,
            "source": "football-data.org",
            "demo": False,
            "live": live,
            "upcoming": [card for card in selected_cards if card["status"] in UPCOMING],
            "results": [card for card in selected_cards if card["status"] in FINISHED],
            "recent": [card for card in previous_cards if card["status"] in FINISHED],
            "nextDay": [card for card in next_cards if card["status"] in UPCOMING or card["live"]],
            "other": [card for card in selected_cards if card["status"] not in UPCOMING and card["status"] not in FINISHED and not card["live"]],
            "competitions": sorted(counts.values(), key=lambda item: item["name"] or ""),
        }

    async def raw_match(self, match_id: int) -> dict:
        path = f"matches/{match_id}"
        key = path + "?"
        cached = await self.client.cache.get(key)
        if cached is not None:
            return cached
        data = await self.client._request(path, {})
        status = data.get("status")
        if status in {"IN_PLAY", "PAUSED", "EXTRA_TIME", "PENALTY_SHOOTOUT"}:
            ttl = 20
        elif status in FINISHED:
            ttl = 6 * 3600
        else:
            ttl = 60
        await self.client.cache.set(key, data, ttl)
        return data

    async def match(self, match_id: int) -> dict:
        raw = await self.raw_match(match_id)
        card = normalize_match(raw)
        self.index.add_team(card.get("home"))
        self.index.add_team(card.get("away"))
        self.index.add_competition(card.get("competition"))
        self.index.save()
        comparison = {"available": False, "note": "Información no disponible"}
        code = (card.get("competition") or {}).get("code")
        if code and card.get("home") and card.get("away"):
            try:
                table = await self.standings(code)
                comparison = season_comparison(
                    table["tables"],
                    card["home"]["id"],
                    card["away"]["id"],
                    card["competition"]["name"],
                )
            except (NotFoundError, UpstreamError):
                comparison = {"available": False, "note": "Información no disponible"}
        return {
            **card,
            "source": "football-data.org",
            "demo": False,
            "lineupsAvailable": False,
            "lineupNote": "Información no disponible. La API no publica la alineación inicial de este partido.",
            "matchStats": empty_match_stats(),
            "seasonComparison": comparison,
        }

    async def h2h(self, match_id: int) -> dict:
        raw = await self.raw_match(match_id)
        card = normalize_match(raw)
        if not card.get("home") or not card.get("away"):
            raise NotFoundError(str(match_id))
        try:
            payload = await self.client.get(f"matches/{match_id}/head2head", {"limit": 10}, ttl=6 * 3600)
        except NotFoundError:
            return {"available": False, "played": 0, "matches": [], "note": "Información no disponible"}
        return build_h2h(payload, card["home"]["id"], card["away"]["id"])

    async def _team_matches(self, team_id: int) -> dict:
        today = datetime.now(TZ).date()
        return await self.client.get(
            f"teams/{team_id}/matches",
            {
                "dateFrom": (today - timedelta(days=320)).isoformat(),
                "dateTo": (today + timedelta(days=120)).isoformat(),
                "limit": 50,
            },
            ttl=10 * 60,
        )

    async def _season_matches(self, code: str | None, year: int | None) -> dict:
        if not code:
            return {"matches": []}
        params = {"season": year} if year else None
        try:
            return await self.client.get(f"competitions/{code}/matches", params, ttl=6 * 3600)
        except (NotFoundError, UpstreamError):
            if not year:
                return {"matches": []}
            try:
                return await self.client.get(f"competitions/{code}/matches", ttl=6 * 3600)
            except (NotFoundError, UpstreamError):
                return {"matches": []}

    async def _prediction_context(self, match_id: int) -> dict:
        raw = await self.raw_match(match_id)
        card = normalize_match(raw)
        if not card.get("home") or not card.get("away"):
            raise NotFoundError(str(match_id))
        home_id = card["home"]["id"]
        away_id = card["away"]["id"]
        code = (card.get("competition") or {}).get("code")
        season = raw.get("season") or {}
        year = int(season["startDate"][:4]) if season.get("startDate") else None
        home_payload, away_payload, h2h_payload, season_payload = await asyncio.gather(
            self._team_matches(home_id),
            self._team_matches(away_id),
            self._safe_h2h(match_id),
            self._season_matches(code, year),
        )
        h2h = build_h2h(h2h_payload, home_id, away_id) if h2h_payload else {
            "available": False,
            "played": 0,
            "matches": [],
            "note": "Información no disponible",
        }
        return {
            "raw": raw,
            "card": card,
            "home_rows": team_result_rows(home_payload, home_id),
            "away_rows": team_result_rows(away_payload, away_id),
            "season_rows": season_goal_rows(season_payload),
            "h2h": h2h,
            "home_matches": home_payload,
            "away_matches": away_payload,
        }

    async def prediction(self, match_id: int, window: int = 10) -> dict:
        ctx = await self._prediction_context(match_id)
        card = ctx["card"]
        result = build_prediction(
            card["home"]["name"],
            card["away"]["name"],
            card["home"]["id"],
            card["away"]["id"],
            ctx["home_rows"],
            ctx["away_rows"],
            ctx["season_rows"],
            ctx["h2h"],
            parse_utc(card.get("utcDate")),
            window=window,
        )
        paragraphs, explanation = await polish_analysis(result.get("analysis") or [])
        result["analysis"] = paragraphs
        result["explanation"] = explanation
        result["source"] = "football-data.org"
        result["match"] = {
            "id": card["id"],
            "utcDate": card["utcDate"],
            "home": card["home"],
            "away": card["away"],
            "competition": card["competition"],
        }
        return result

    async def explorer(
        self,
        match_id: int,
        window: int = 10,
        unavailable_home: list[int] | None = None,
        unavailable_away: list[int] | None = None,
    ) -> dict:
        window = 5 if window <= 5 else 10 if window <= 10 else 20
        ctx = await self._prediction_context(match_id)
        card = ctx["card"]
        home_team, away_team = await asyncio.gather(
            self.team(card["home"]["id"]),
            self.team(card["away"]["id"]),
        )
        home_lineup = lineup_factors(home_team["squad"], set(unavailable_home or []))
        away_lineup = lineup_factors(away_team["squad"], set(unavailable_away or []))
        baseline = build_prediction(
            card["home"]["name"],
            card["away"]["name"],
            card["home"]["id"],
            card["away"]["id"],
            ctx["home_rows"],
            ctx["away_rows"],
            ctx["season_rows"],
            ctx["h2h"],
            parse_utc(card.get("utcDate")),
            window=window,
        )
        scenario = build_prediction(
            card["home"]["name"],
            card["away"]["name"],
            card["home"]["id"],
            card["away"]["id"],
            ctx["home_rows"],
            ctx["away_rows"],
            ctx["season_rows"],
            ctx["h2h"],
            parse_utc(card.get("utcDate")),
            window=window,
            home_lineup=home_lineup,
            away_lineup=away_lineup,
        )

        def calendar_from_rows(rows: list[dict], upcoming_cards: list[dict]) -> dict:
            now = datetime.now(TZ)
            finished = []
            for row in rows:
                moment = parse_utc(row.get("date"))
                if moment is not None:
                    finished.append(moment.astimezone(TZ))
            finished.sort()
            upcoming_dates = []
            for item in upcoming_cards:
                moment = parse_utc(item.get("utcDate"))
                if moment is not None and moment.astimezone(TZ) >= now:
                    upcoming_dates.append(moment.astimezone(TZ))
            upcoming_dates.sort()
            last_14 = sum(1 for moment in finished if 0 <= (now - moment).days <= 14)
            last_30 = sum(1 for moment in finished if 0 <= (now - moment).days <= 30)
            return {
                "kind": "estimacion",
                "matchesLast14Days": last_14,
                "matchesLast30Days": last_30,
                "daysSinceLastMatch": (now.date() - finished[-1].date()).days if finished else None,
                "daysUntilNext": (upcoming_dates[0].date() - now.date()).days if upcoming_dates else None,
                "note": "Estimación estadística a partir del calendario. No indica fatiga individual ni una lesión.",
            }

        def pack_team(profile: dict, rows: list[dict], payload: dict, side: str) -> dict:
            finished_cards = []
            upcoming_cards = []
            for match in payload.get("matches") or []:
                if not (match.get("homeTeam") or {}).get("id") or not (match.get("awayTeam") or {}).get("id"):
                    continue
                card_item = normalize_match(match)
                if card_item["status"] in FINISHED:
                    finished_cards.append(card_item)
                elif card_item["status"] in UPCOMING:
                    upcoming_cards.append(card_item)
            finished_cards.sort(key=lambda item: item.get("utcDate") or "", reverse=True)
            unavailable = set((unavailable_home if side == "home" else unavailable_away) or [])
            form = summarize(rows[:window])
            return {
                "team": {
                    "id": profile["id"],
                    "name": profile["name"],
                    "shortName": profile["shortName"],
                    "tla": profile["tla"],
                    "crest": profile["crest"],
                    "country": profile.get("country"),
                },
                "standing": profile.get("standing"),
                "form": form,
                "recentMatches": finished_cards[:window],
                "squad": [
                    {
                        **player,
                        "available": player["id"] not in unavailable,
                        "medicalStatus": "Sin reporte médico",
                    }
                    for player in profile["squad"]
                ],
                "calendar": calendar_from_rows(rows, upcoming_cards),
                "medical": {
                    "injured": "Información no disponible",
                    "injuryType": "Información no disponible",
                    "recovery": "Información no disponible",
                    "suspended": "Información no disponible",
                    "doubtful": "Información no disponible",
                    "minutes": "Información no disponible",
                    "note": "Reporte médico no confirmado. football-data.org no publica lesiones ni sanciones.",
                },
            }

        delta = None
        if baseline.get("available") and scenario.get("available"):
            base_p = baseline["probabilities"]
            scen_p = scenario["probabilities"]
            delta = {
                "home": round(scen_p["home"] - base_p["home"], 1),
                "draw": round(scen_p["draw"] - base_p["draw"], 1),
                "away": round(scen_p["away"] - base_p["away"], 1),
                "lambdaHome": round(scenario["lambdas"]["home"] - baseline["lambdas"]["home"], 2),
                "lambdaAway": round(scenario["lambdas"]["away"] - baseline["lambdas"]["away"], 2),
            }

        return {
            "match": card,
            "window": window,
            "windows": [5, 10, 20],
            "source": "football-data.org",
            "home": pack_team(home_team, ctx["home_rows"], ctx["home_matches"], "home"),
            "away": pack_team(away_team, ctx["away_rows"], ctx["away_matches"], "away"),
            "baseline": {
                "available": baseline.get("available"),
                "probabilities": baseline.get("probabilities"),
                "lambdas": baseline.get("lambdas"),
                "confidence": baseline.get("confidence"),
            },
            "scenario": {
                "available": scenario.get("available"),
                "reason": scenario.get("reason"),
                "probabilities": scenario.get("probabilities"),
                "lambdas": scenario.get("lambdas"),
                "overUnder": scenario.get("overUnder"),
                "scorelines": scenario.get("scorelines"),
                "confidence": scenario.get("confidence"),
                "analysis": scenario.get("analysis") or [],
                "lineup": scenario.get("lineup"),
            },
            "delta": delta,
            "unavailable": {
                "home": unavailable_home or [],
                "away": unavailable_away or [],
            },
            "notes": [
                "Haz clic en un escudo para abrir las estadísticas de ese equipo dentro del explorador.",
                "Selecciona un jugador para ver su estado físico. Los partes médicos confirmados no están en la API.",
                "Cambia la ventana a 5, 10 o 20 partidos para recalcular la forma reciente.",
                "Marca jugadores como no disponibles para ver un escenario de alineación; no inventa lesiones.",
            ],
        }

    async def _safe_h2h(self, match_id: int) -> dict | None:
        try:
            return await self.client.get(f"matches/{match_id}/head2head", {"limit": 10}, ttl=6 * 3600)
        except NotFoundError:
            return None

    async def team(self, team_id: int) -> dict:
        today = datetime.now(TZ).date()
        raw, matches = await asyncio.gather(
            self.client.get(f"teams/{team_id}", ttl=12 * 3600),
            self._team_matches(team_id),
        )
        country = (raw.get("area") or {}).get("name")
        brief = team_brief(raw)
        self.index.add_team(brief, country)
        squad = []
        for person in raw.get("squad") or []:
            player = map_player(person, today)
            squad.append(player)
            self.index.add_player(player, brief)
        self.index.save()
        competitions = []
        for running in raw.get("runningCompetitions") or []:
            brief = competition_brief(running)
            if brief:
                competitions.append(brief)
        primary = next((item for item in raw.get("runningCompetitions") or [] if item.get("type") == "LEAGUE"), None)
        if primary is None and raw.get("runningCompetitions"):
            primary = raw["runningCompetitions"][0]
        standing = None
        if primary and primary.get("code"):
            try:
                table = await self.standings(primary["code"])
                total = find_row(table["tables"], team_id, "TOTAL")
                if total:
                    standing = {
                        **total,
                        "competition": competition_brief(primary),
                        "homeRecord": find_row(table["tables"], team_id, "HOME"),
                        "awayRecord": find_row(table["tables"], team_id, "AWAY"),
                    }
            except (NotFoundError, UpstreamError):
                standing = None
        cards = []
        for match in matches.get("matches") or []:
            if not (match.get("homeTeam") or {}).get("id") or not (match.get("awayTeam") or {}).get("id"):
                continue
            cards.append(normalize_match(match))
        results = [card for card in cards if card["status"] in FINISHED]
        results.sort(key=lambda card: card.get("utcDate") or "", reverse=True)
        if standing:
            derived_all = derived_record(results, team_id, "all")
            if derived_all and not standing.get("form"):
                standing["form"] = derived_all["form"]
            if not standing.get("homeRecord"):
                standing["homeRecord"] = derived_record(results, team_id, "home")
            if not standing.get("awayRecord"):
                standing["awayRecord"] = derived_record(results, team_id, "away")
        upcoming = [card for card in cards if card["status"] in UPCOMING]
        upcoming.sort(key=lambda card: card.get("utcDate") or "")
        coach = raw.get("coach") or {}
        venue = raw.get("venue") if isinstance(raw.get("venue"), str) and raw.get("venue").strip() else None
        return {
            "id": raw.get("id"),
            "name": raw.get("name"),
            "shortName": raw.get("shortName"),
            "tla": raw.get("tla"),
            "crest": raw.get("crest"),
            "country": country,
            "countryFlag": (raw.get("area") or {}).get("flag"),
            "founded": raw.get("founded"),
            "venue": venue,
            "clubColors": raw.get("clubColors"),
            "website": raw.get("website"),
            "coach": coach.get("name"),
            "competitions": competitions,
            "standing": standing,
            "squad": squad,
            "results": results[:8],
            "upcoming": upcoming[:5],
            "source": "football-data.org",
        }

    async def availability(self, team_id: int) -> dict:
        profile = await self.team(team_id)
        matches = await self._team_matches(team_id)
        now = datetime.now(TZ)
        finished_dates = []
        upcoming_dates = []
        for match in matches.get("matches") or []:
            home = (match.get("homeTeam") or {}).get("id")
            away = (match.get("awayTeam") or {}).get("id")
            if team_id not in (home, away):
                continue
            moment = parse_utc(match.get("utcDate"))
            if moment is None:
                continue
            local = moment.astimezone(TZ)
            if match.get("status") in FINISHED and local <= now:
                finished_dates.append(local)
            elif match.get("status") in UPCOMING and local >= now:
                upcoming_dates.append(local)
        finished_dates.sort()
        upcoming_dates.sort()
        last_14 = sum(1 for moment in finished_dates if 0 <= (now - moment).days <= 14)
        last_30 = sum(1 for moment in finished_dates if 0 <= (now - moment).days <= 30)
        days_since = (now.date() - finished_dates[-1].date()).days if finished_dates else None
        days_until = (upcoming_dates[0].date() - now.date()).days if upcoming_dates else None
        return {
            "team": {"id": profile["id"], "name": profile["name"], "shortName": profile["shortName"], "tla": profile["tla"], "crest": profile["crest"]},
            "source": "football-data.org",
            "medicalReportsAvailable": False,
            "updatedAt": now.isoformat(),
            "medical": {
                "injured": "Información no disponible",
                "injuryType": "Información no disponible",
                "recovery": "Información no disponible",
                "suspended": "Información no disponible",
                "doubtful": "Información no disponible",
                "minutes": "Información no disponible",
                "note": "Reporte médico no confirmado. football-data.org no publica lesiones, sanciones ni minutos.",
            },
            "calendar": {
                "kind": "estimacion",
                "matchesLast14Days": last_14,
                "matchesLast30Days": last_30,
                "daysSinceLastMatch": days_since,
                "daysUntilNext": days_until,
                "note": "Estimación estadística a partir del calendario del equipo. No indica fatiga individual ni una lesión.",
            },
            "squad": [
                {
                    "id": player["id"],
                    "name": player["name"],
                    "positionLabel": player["positionLabel"],
                    "medicalStatus": "Sin reporte médico",
                }
                for player in profile["squad"]
            ],
        }

    async def player(self, player_id: int, team_id: int | None) -> dict:
        today = datetime.now(TZ).date()
        person = None
        try:
            person = await self.client.get(f"persons/{player_id}", ttl=12 * 3600)
        except NotFoundError:
            person = None
        team_raw = None
        if team_id:
            try:
                team_raw = await self.client.get(f"teams/{team_id}", ttl=12 * 3600)
            except NotFoundError:
                team_raw = None
        if person is None and team_raw:
            person = next((member for member in team_raw.get("squad") or [] if member.get("id") == player_id), None)
        if not person:
            raise NotFoundError(str(player_id))
        if team_raw and not isinstance(person.get("shirtNumber"), int):
            squad_member = next((member for member in team_raw.get("squad") or [] if member.get("id") == player_id), None)
            if squad_member and isinstance(squad_member.get("shirtNumber"), int):
                person = {**person, "shirtNumber": squad_member["shirtNumber"]}
        current = person.get("currentTeam") if isinstance(person.get("currentTeam"), dict) else None
        team = team_brief(team_raw) or team_brief(current)
        profile = map_player(person, today)
        profile["team"] = team
        photo = person.get("photo") if isinstance(person.get("photo"), str) else None
        profile["photo"] = photo
        profile["photoNote"] = None if photo else "Información no disponible"
        code = None
        competition_name = None
        if team_raw:
            running = team_raw.get("runningCompetitions") or []
            chosen = next((item for item in running if item.get("type") == "LEAGUE"), None) or (running[0] if running else None)
            if chosen:
                code = chosen.get("code")
                competition_name = chosen.get("name")
        stats = {
            "available": False,
            "competition": competition_name,
            "goals": None,
            "assists": None,
            "playedMatches": None,
            "penalties": None,
            "minutes": None,
            "note": "Información no disponible",
        }
        if code:
            try:
                scorers = await self.client.get(f"competitions/{code}/scorers", {"limit": 100}, ttl=6 * 3600)
            except (NotFoundError, UpstreamError):
                scorers = {"scorers": []}
            for item in scorers.get("scorers") or []:
                if (item.get("player") or {}).get("id") != player_id:
                    continue
                stats = {
                    "available": True,
                    "competition": competition_name,
                    "goals": item.get("goals") if isinstance(item.get("goals"), int) else None,
                    "assists": item.get("assists") if isinstance(item.get("assists"), int) else None,
                    "playedMatches": item.get("playedMatches") if isinstance(item.get("playedMatches"), int) else None,
                    "penalties": item.get("penalties") if isinstance(item.get("penalties"), int) else None,
                    "minutes": None,
                    "note": "Minutos: información no disponible.",
                }
                break
        profile["seasonStats"] = stats
        profile["availability"] = {
            "medical": "Información no disponible",
            "note": "La API no publica lesiones confirmadas, suspensiones ni tiempo de recuperación.",
        }
        profile["trend"] = {
            "available": False,
            "note": "Información no disponible. La API no entrega la evolución partido a partido del jugador.",
        }
        profile["source"] = "football-data.org"
        self.index.add_player(profile, team)
        self.index.save()
        return profile

    async def competition(self, code: str) -> dict:
        table = await self.standings(code)
        scorers = []
        try:
            payload = await self.client.get(f"competitions/{code.upper()}/scorers", {"limit": 20}, ttl=6 * 3600)
        except (NotFoundError, UpstreamError):
            payload = {"scorers": []}
        for item in payload.get("scorers") or []:
            player = item.get("player") or {}
            team = team_brief(item.get("team"))
            entry = {
                "player": {
                    "id": player.get("id"),
                    "name": player.get("name"),
                    "nationality": player.get("nationality"),
                    "position": player.get("position"),
                },
                "team": team,
                "goals": item.get("goals") if isinstance(item.get("goals"), int) else None,
                "assists": item.get("assists") if isinstance(item.get("assists"), int) else None,
                "penalties": item.get("penalties") if isinstance(item.get("penalties"), int) else None,
                "playedMatches": item.get("playedMatches") if isinstance(item.get("playedMatches"), int) else None,
            }
            scorers.append(entry)
            if player.get("id") and player.get("name"):
                self.index.add_player(
                    {"id": player["id"], "name": player["name"], "nationality": player.get("nationality")},
                    team,
                )
        self.index.save()
        return {**table, "scorers": scorers}

    def search(self, query: str) -> dict:
        return self.index.search(query)


async def polish_analysis(paragraphs: list[str]) -> tuple[list[str], str]:
    api_key = OPENAI_API_KEY or os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key or not paragraphs:
        return paragraphs, "estadistico"
    original = "\n\n".join(paragraphs)
    try:
        async with httpx.AsyncClient(timeout=12) as http:
            response = await http.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": "gpt-4o-mini",
                    "temperature": 0.2,
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "Reescribes un análisis de fútbol en español claro, en párrafos separados por una línea en blanco. "
                                "No agregues cifras, nombres, lesiones ni porcentajes que no estén en el texto. "
                                "Conserva 'información no disponible' cuando aparezca."
                            ),
                        },
                        {"role": "user", "content": original},
                    ],
                },
            )
            response.raise_for_status()
            text = response.json()["choices"][0]["message"]["content"].strip()
    except (httpx.HTTPError, KeyError, IndexError, TypeError):
        logger.exception("OpenAI no pudo reescribir el análisis")
        return paragraphs, "estadistico"
    rewritten = [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]
    original_numbers = set(NUMBER_RE.findall(original))
    if not rewritten or not set(NUMBER_RE.findall(text)) <= original_numbers:
        return paragraphs, "estadistico"
    return rewritten, "openai"
