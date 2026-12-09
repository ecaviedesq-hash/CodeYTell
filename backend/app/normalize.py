from __future__ import annotations

from datetime import date, datetime
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Bogota")

LIVE = {"IN_PLAY", "PAUSED", "EXTRA_TIME", "PENALTY_SHOOTOUT"}
FINISHED = {"FINISHED", "AWARDED"}
UPCOMING = {"TIMED", "SCHEDULED"}

STATUS_LABELS = {
    "SCHEDULED": "Próximo",
    "TIMED": "Próximo",
    "IN_PLAY": "En vivo",
    "PAUSED": "Descanso",
    "EXTRA_TIME": "Prórroga",
    "PENALTY_SHOOTOUT": "Penales",
    "FINISHED": "Finalizado",
    "AWARDED": "Adjudicado",
    "POSTPONED": "Aplazado",
    "SUSPENDED": "Suspendido",
    "CANCELLED": "Cancelado",
}

STAGE_LABELS = {
    "REGULAR_SEASON": "Temporada regular",
    "LEAGUE_STAGE": "Fase de liga",
    "GROUP_STAGE": "Fase de grupos",
    "LAST_32": "Dieciseisavos",
    "LAST_16": "Octavos",
    "QUARTER_FINALS": "Cuartos",
    "SEMI_FINALS": "Semifinal",
    "FINAL": "Final",
    "THIRD_PLACE": "Tercer puesto",
    "PLAYOFFS": "Playoffs",
    "QUALIFICATION": "Clasificación",
}

POSITIONS = {
    "Goalkeeper": "Portero",
    "Defence": "Defensa",
    "Defender": "Defensa",
    "Midfield": "Centrocampista",
    "Midfielder": "Centrocampista",
    "Offence": "Delantero",
    "Attacker": "Delantero",
    "Forward": "Delantero",
}

MATCH_STAT_FIELDS = [
    ("possession", "Posesión"),
    ("shots", "Remates totales"),
    ("shotsOn", "Remates a puerta"),
    ("xg", "Goles esperados (xG)"),
    ("passes", "Pases completados"),
    ("corners", "Córners"),
    ("fouls", "Faltas"),
    ("yellow", "Tarjetas amarillas"),
    ("red", "Tarjetas rojas"),
]


def local_date(utc_iso: str) -> str:
    moment = datetime.fromisoformat(utc_iso.replace("Z", "+00:00")).astimezone(TZ)
    return moment.date().isoformat()


def parse_utc(utc_iso: str | None) -> datetime | None:
    if not utc_iso:
        return None
    try:
        return datetime.fromisoformat(utc_iso.replace("Z", "+00:00"))
    except ValueError:
        return None


def team_brief(team: dict | None) -> dict | None:
    if not team or not team.get("id"):
        return None
    name = team.get("name") or "Equipo"
    return {
        "id": team.get("id"),
        "name": name,
        "shortName": team.get("shortName") or team.get("tla") or name,
        "tla": team.get("tla") or name[:3].upper(),
        "crest": team.get("crest") or None,
    }


def competition_brief(competition: dict | None) -> dict | None:
    if not competition or not competition.get("code") and not competition.get("name"):
        return None
    return {
        "id": competition.get("id"),
        "name": competition.get("name"),
        "code": competition.get("code"),
        "emblem": competition.get("emblem"),
    }


def _number(value):
    return value if isinstance(value, int) else None


def public_score(status: str, score: dict | None) -> dict:
    if status not in LIVE and status not in FINISHED:
        return {"home": None, "away": None, "htHome": None, "htAway": None, "winner": None}
    score = score or {}
    full_time = score.get("fullTime") or {}
    half_time = score.get("halfTime") or {}
    return {
        "home": _number(full_time.get("home")),
        "away": _number(full_time.get("away")),
        "htHome": _number(half_time.get("home")),
        "htAway": _number(half_time.get("away")),
        "winner": score.get("winner"),
    }


def venue_name(match: dict) -> str | None:
    venue = match.get("venue")
    if isinstance(venue, str) and venue.strip():
        return venue.strip()
    if isinstance(venue, dict):
        name = venue.get("name") or ""
        city = venue.get("city") or ""
        text = " · ".join(part for part in (name, city) if part)
        return text or None
    return None


def referee_name(match: dict) -> str | None:
    referees = match.get("referees") or []
    if not referees:
        return None
    return referees[0].get("name") or None


def stage_label(stage: str | None) -> str | None:
    if not stage:
        return None
    if stage in STAGE_LABELS:
        return STAGE_LABELS[stage]
    return stage.replace("_", " ").capitalize()


def normalize_match(match: dict) -> dict:
    status = match.get("status") or "SCHEDULED"
    utc_date = match.get("utcDate")
    stage = match.get("stage")
    minute = match.get("minute")
    return {
        "id": match.get("id"),
        "utcDate": utc_date,
        "localDate": local_date(utc_date) if utc_date else None,
        "status": status,
        "statusLabel": STATUS_LABELS.get(status, status),
        "live": status in LIVE,
        "matchday": match.get("matchday"),
        "stage": stage,
        "stageLabel": stage_label(stage),
        "venue": venue_name(match),
        "referee": referee_name(match),
        "competition": competition_brief(match.get("competition")),
        "home": team_brief(match.get("homeTeam")),
        "away": team_brief(match.get("awayTeam")),
        "score": public_score(status, match.get("score")),
        "minute": minute if isinstance(minute, int) else None,
        "lastUpdated": match.get("lastUpdated"),
    }


def empty_match_stats() -> list[dict]:
    return [{"key": key, "label": label, "home": None, "away": None} for key, label in MATCH_STAT_FIELDS]


def form_list(value) -> list[str]:
    if not isinstance(value, str) or not value.strip():
        return []
    parts = [part.strip() for part in value.split(",")] if "," in value else list(value.strip())
    return [part[0].upper() for part in parts if part and part[0].upper() in {"W", "D", "L"}]


def standing_row(row: dict) -> dict:
    return {
        "position": row.get("position"),
        "played": row.get("playedGames"),
        "won": row.get("won"),
        "draw": row.get("draw"),
        "lost": row.get("lost"),
        "points": row.get("points"),
        "goalsFor": row.get("goalsFor"),
        "goalsAgainst": row.get("goalsAgainst"),
        "goalDifference": row.get("goalDifference"),
        "form": form_list(row.get("form")),
        "team": team_brief(row.get("team")),
        "group": row.get("group"),
    }


def tables_from_standings(payload: dict) -> dict:
    tables: dict[str, list] = {}
    for block in payload.get("standings") or []:
        kind = block.get("type") or "TOTAL"
        group = block.get("group")
        rows = []
        for row in block.get("table") or []:
            parsed = standing_row(row)
            if group:
                parsed["group"] = group
            rows.append(parsed)
        tables.setdefault(kind, []).extend(rows)
    return tables


def find_row(tables: dict, team_id: int, kind: str = "TOTAL") -> dict | None:
    for row in tables.get(kind) or []:
        team = row.get("team") or {}
        if team.get("id") == team_id:
            return row
    return None


def season_comparison(tables: dict, home_id: int, away_id: int, competition_name: str) -> dict:
    home = find_row(tables, home_id)
    away = find_row(tables, away_id)
    if not home or not away:
        return {"available": False, "note": "Información no disponible"}
    rows = [
        {"key": "position", "label": "Posición", "home": home.get("position"), "away": away.get("position")},
        {"key": "points", "label": "Puntos", "home": home.get("points"), "away": away.get("points")},
        {"key": "played", "label": "Partidos", "home": home.get("played"), "away": away.get("played")},
        {"key": "won", "label": "Victorias", "home": home.get("won"), "away": away.get("won")},
        {"key": "goalsFor", "label": "Goles a favor", "home": home.get("goalsFor"), "away": away.get("goalsFor")},
        {"key": "goalsAgainst", "label": "Goles en contra", "home": home.get("goalsAgainst"), "away": away.get("goalsAgainst")},
        {"key": "goalDifference", "label": "Diferencia", "home": home.get("goalDifference"), "away": away.get("goalDifference")},
    ]
    return {
        "available": True,
        "competition": competition_name,
        "note": "Cifras de la tabla de la temporada, no estadísticas del partido.",
        "rows": rows,
        "homeForm": home.get("form") or [],
        "awayForm": away.get("form") or [],
        "homePosition": home.get("position"),
        "awayPosition": away.get("position"),
    }


def derived_record(cards: list[dict], team_id: int, side: str) -> dict | None:
    selected = []
    for card in cards:
        if card.get("status") not in FINISHED:
            continue
        home = (card.get("home") or {}).get("id")
        away = (card.get("away") or {}).get("id")
        if side == "home" and home != team_id:
            continue
        if side == "away" and away != team_id:
            continue
        if team_id not in (home, away):
            continue
        score = card.get("score") or {}
        if home == team_id:
            scored, conceded = score.get("home"), score.get("away")
        else:
            scored, conceded = score.get("away"), score.get("home")
        if not isinstance(scored, int) or not isinstance(conceded, int):
            continue
        if scored > conceded:
            mark = "W"
        elif scored == conceded:
            mark = "D"
        else:
            mark = "L"
        selected.append((card.get("utcDate") or "", scored, conceded, mark))
    if not selected:
        return None
    selected.sort(key=lambda item: item[0], reverse=True)
    won = sum(1 for item in selected if item[3] == "W")
    draw = sum(1 for item in selected if item[3] == "D")
    lost = sum(1 for item in selected if item[3] == "L")
    goals_for = sum(item[1] for item in selected)
    goals_against = sum(item[2] for item in selected)
    return {
        "position": None,
        "played": len(selected),
        "won": won,
        "draw": draw,
        "lost": lost,
        "points": won * 3 + draw,
        "goalsFor": goals_for,
        "goalsAgainst": goals_against,
        "goalDifference": goals_for - goals_against,
        "form": [item[3] for item in selected[:5]],
        "team": None,
        "derived": True,
    }


def team_result_rows(payload: dict, team_id: int) -> list[dict]:
    rows = []
    for match in payload.get("matches") or []:
        if match.get("status") not in FINISHED:
            continue
        home = match.get("homeTeam") or {}
        away = match.get("awayTeam") or {}
        full_time = (match.get("score") or {}).get("fullTime") or {}
        if home.get("id") == team_id:
            scored, conceded, venue = full_time.get("home"), full_time.get("away"), "home"
        elif away.get("id") == team_id:
            scored, conceded, venue = full_time.get("away"), full_time.get("home"), "away"
        else:
            continue
        if not isinstance(scored, int) or not isinstance(conceded, int):
            continue
        rows.append({"date": match.get("utcDate"), "gf": scored, "ga": conceded, "venue": venue})
    rows.sort(key=lambda row: row.get("date") or "", reverse=True)
    return rows


def season_goal_rows(payload: dict) -> list[dict]:
    rows = []
    for match in payload.get("matches") or []:
        if match.get("status") not in FINISHED:
            continue
        full_time = (match.get("score") or {}).get("fullTime") or {}
        home_goals = full_time.get("home")
        away_goals = full_time.get("away")
        home_id = (match.get("homeTeam") or {}).get("id")
        away_id = (match.get("awayTeam") or {}).get("id")
        if not all(isinstance(value, int) for value in (home_goals, away_goals, home_id, away_id)):
            continue
        rows.append({"homeId": home_id, "awayId": away_id, "gh": home_goals, "ga": away_goals})
    return rows


def build_h2h(payload: dict, home_id: int, away_id: int) -> dict:
    cards = []
    played = home_wins = draws = away_wins = home_goals = away_goals = 0
    for match in payload.get("matches") or []:
        try:
            cards.append(normalize_match(match))
        except (TypeError, ValueError):
            continue
        if match.get("status") not in FINISHED:
            continue
        full_time = (match.get("score") or {}).get("fullTime") or {}
        scored_home = full_time.get("home")
        scored_away = full_time.get("away")
        if not isinstance(scored_home, int) or not isinstance(scored_away, int):
            continue
        match_home = (match.get("homeTeam") or {}).get("id")
        match_away = (match.get("awayTeam") or {}).get("id")
        if match_home == home_id:
            goals_for, goals_against = scored_home, scored_away
        elif match_away == home_id:
            goals_for, goals_against = scored_away, scored_home
        elif match_home == away_id or match_away == away_id:
            continue
        else:
            continue
        played += 1
        home_goals += goals_for
        away_goals += goals_against
        if goals_for > goals_against:
            home_wins += 1
        elif goals_for == goals_against:
            draws += 1
        else:
            away_wins += 1
    cards.sort(key=lambda card: card.get("utcDate") or "", reverse=True)
    if played == 0:
        return {"available": False, "played": 0, "matches": cards, "note": "Información no disponible"}
    return {
        "available": True,
        "played": played,
        "homeWins": home_wins,
        "draws": draws,
        "awayWins": away_wins,
        "homeGoals": home_goals,
        "awayGoals": away_goals,
        "matches": cards,
        "note": None,
    }


def age_years(dob: str | None, today: date) -> int | None:
    if not dob:
        return None
    try:
        born = date.fromisoformat(dob[:10])
    except ValueError:
        return None
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


def map_player(person: dict, today: date) -> dict:
    position = person.get("position")
    dob = person.get("dateOfBirth")
    shirt = person.get("shirtNumber")
    return {
        "id": person.get("id"),
        "name": person.get("name"),
        "nationality": person.get("nationality"),
        "position": position,
        "positionLabel": POSITIONS.get(position, "Información no disponible"),
        "dateOfBirth": dob,
        "age": age_years(dob, today),
        "shirtNumber": shirt if isinstance(shirt, int) else None,
    }
