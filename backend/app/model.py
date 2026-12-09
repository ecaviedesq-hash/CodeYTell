from __future__ import annotations

import math
from datetime import datetime

RHO = -0.1
RECENT_WEIGHT = 0.3
SEASON_WEIGHT = 0.7
MIN_MATCHES = 3
MAX_GOALS = 6
REST_SHORT_DAYS = 3
REST_SHORT_FACTOR = 0.97
REST_LONG_DAYS = 8
REST_LONG_FACTOR = 1.02

METHODOLOGY = [
    "Las tasas de gol salen de un modelo de Poisson de ataque y defensa ajustado por máxima verosimilitud sobre los partidos finalizados de la competición.",
    "Cuando hay forma reciente suficiente, el 70% de la tasa viene de ese ajuste de temporada y el 30% de los últimos partidos de cada equipo.",
    "Los marcadores bajos se corrigen con Dixon-Coles y un parámetro fijo ρ = -0.1. No se reestima ρ porque la muestra de un solo partido no alcanza.",
    "Si un equipo jugó hace 3 días o menos, su tasa ofensiva baja un 3%. Si pasaron 8 días o más, sube un 2%.",
    "Lesiones, suspensiones y minutos no entran en el cálculo: football-data.org no publica esa información.",
]


def poisson_pmf(goals: int, lam: float) -> float:
    if lam <= 0:
        return 1.0 if goals == 0 else 0.0
    return math.exp(-lam) * (lam**goals) / math.factorial(goals)


def dixon_coles_tau(home_goals: int, away_goals: int, lam_home: float, lam_away: float, rho: float = RHO) -> float:
    if home_goals == 0 and away_goals == 0:
        value = 1 - (lam_home * lam_away * rho)
    elif home_goals == 0 and away_goals == 1:
        value = 1 + (lam_home * rho)
    elif home_goals == 1 and away_goals == 0:
        value = 1 + (lam_away * rho)
    elif home_goals == 1 and away_goals == 1:
        value = 1 - rho
    else:
        value = 1.0
    return max(value, 0.0)


def score_matrix(lam_home: float, lam_away: float) -> list[tuple[int, int, float]]:
    raw: list[tuple[int, int, float]] = []
    for home_goals in range(MAX_GOALS + 1):
        for away_goals in range(MAX_GOALS + 1):
            probability = (
                poisson_pmf(home_goals, lam_home)
                * poisson_pmf(away_goals, lam_away)
                * dixon_coles_tau(home_goals, away_goals, lam_home, lam_away)
            )
            raw.append((home_goals, away_goals, max(probability, 0.0)))
    total = sum(item[2] for item in raw)
    if total <= 0:
        return []
    return [(home_goals, away_goals, probability / total) for home_goals, away_goals, probability in raw]


def round_percentages(weights: dict[str, float], decimals: int = 1) -> dict[str, float]:
    cleaned = {key: max(value, 0.0) for key, value in weights.items()}
    total = sum(cleaned.values())
    if total <= 0:
        share = 1 / len(cleaned)
        cleaned = {key: share for key in cleaned}
        total = 1.0
    cleaned = {key: value / total for key, value in cleaned.items()}
    factor = 10**decimals
    units = 100 * factor
    scaled = {key: weight * units for key, weight in cleaned.items()}
    base = {key: int(math.floor(value)) for key, value in scaled.items()}
    leftover = int(units - sum(base.values()))
    order = sorted(scaled, key=lambda key: scaled[key] - base[key], reverse=True)
    for index in range(max(leftover, 0)):
        base[order[index % len(order)]] += 1
    return {key: base[key] / factor for key in cleaned}


def _mean(values: list[float]) -> float:
    return sum(values) / len(values)


def summarize(rows: list[dict]) -> dict:
    ordered = sorted(rows, key=lambda row: row.get("date") or "", reverse=True)
    if not ordered:
        return {"n": 0, "gf": None, "ga": None, "points": 0, "form": []}
    points = 0
    form: list[str] = []
    for row in ordered:
        if row["gf"] > row["ga"]:
            points += 3
            form.append("W")
        elif row["gf"] == row["ga"]:
            points += 1
            form.append("D")
        else:
            form.append("L")
    return {
        "n": len(ordered),
        "gf": round(_mean([row["gf"] for row in ordered]), 2),
        "ga": round(_mean([row["ga"] for row in ordered]), 2),
        "points": points,
        "form": form,
    }


def _rest_days(rows: list[dict], kickoff: datetime | None) -> int | None:
    if kickoff is None or not rows:
        return None
    dates = []
    for row in rows:
        raw = row.get("date")
        if not raw:
            continue
        try:
            dates.append(datetime.fromisoformat(str(raw).replace("Z", "+00:00")))
        except ValueError:
            continue
    if not dates:
        return None
    last = max(dates)
    kick = kickoff if kickoff.tzinfo else kickoff.replace(tzinfo=last.tzinfo)
    if last.tzinfo is None and kick.tzinfo is not None:
        last = last.replace(tzinfo=kick.tzinfo)
    delta = (kick.date() - last.date()).days
    if delta < 0:
        return None
    return delta


def _rest_factor(days: int | None) -> tuple[float, str | None]:
    if days is None:
        return 1.0, None
    if days <= REST_SHORT_DAYS:
        return REST_SHORT_FACTOR, "corto"
    if days >= REST_LONG_DAYS:
        return REST_LONG_FACTOR, "largo"
    return 1.0, "normal"


def recent_lambdas(home_rows: list[dict], away_rows: list[dict]) -> tuple[float, float] | None:
    home_venue = [row for row in home_rows if row.get("venue") == "home"]
    away_venue = [row for row in away_rows if row.get("venue") == "away"]
    home_used = home_venue if len(home_venue) >= MIN_MATCHES else home_rows
    away_used = away_venue if len(away_venue) >= MIN_MATCHES else away_rows
    if len(home_used) < MIN_MATCHES or len(away_used) < MIN_MATCHES:
        return None
    home_gf = _mean([row["gf"] for row in home_used])
    home_ga = _mean([row["ga"] for row in home_used])
    away_gf = _mean([row["gf"] for row in away_used])
    away_ga = _mean([row["ga"] for row in away_used])
    baseline = max((home_gf + away_gf) / 2, 0.4)
    lam_home = home_gf * (away_ga / baseline)
    lam_away = away_gf * (home_ga / baseline)
    return lam_home, lam_away


def fit_attack_defense(matches: list[dict], steps: int = 280, lr: float = 0.12) -> dict | None:
    usable = [
        match
        for match in matches
        if isinstance(match.get("gh"), int) and isinstance(match.get("ga"), int)
    ]
    teams = sorted({match["homeId"] for match in usable} | {match["awayId"] for match in usable})
    if len(usable) < 20 or len(teams) < 4:
        return None
    index = {team_id: position for position, team_id in enumerate(teams)}
    size = len(teams)
    attack = [0.0] * size
    defense = [0.0] * size
    home = 0.2
    appearances = [0] * size
    for match in usable:
        appearances[index[match["homeId"]]] += 1
        appearances[index[match["awayId"]]] += 1
    if any(count < MIN_MATCHES for count in appearances):
        # El ajuste sigue siendo válido para la liga; los equipos con poca muestra se descartan al predecir.
        pass
    for _ in range(steps):
        grad_attack = [0.0] * size
        grad_defense = [0.0] * size
        grad_home = 0.0
        counts_attack = [0] * size
        counts_defense = [0] * size
        for match in usable:
            home_index = index[match["homeId"]]
            away_index = index[match["awayId"]]
            lam_home = math.exp(home + attack[home_index] + defense[away_index])
            lam_away = math.exp(attack[away_index] + defense[home_index])
            diff_home = lam_home - match["gh"]
            diff_away = lam_away - match["ga"]
            grad_home += diff_home
            grad_attack[home_index] += diff_home
            grad_defense[away_index] += diff_home
            grad_attack[away_index] += diff_away
            grad_defense[home_index] += diff_away
            counts_attack[home_index] += 1
            counts_attack[away_index] += 1
            counts_defense[home_index] += 1
            counts_defense[away_index] += 1
        home -= lr * grad_home / len(usable)
        home = min(0.5, max(0.0, home))
        for position in range(size):
            attack[position] -= lr * grad_attack[position] / max(counts_attack[position], 1)
            defense[position] -= lr * grad_defense[position] / max(counts_defense[position], 1)
            attack[position] = min(1.4, max(-1.4, attack[position]))
            defense[position] = min(1.4, max(-1.4, defense[position]))
        attack_mean = sum(attack) / size
        defense_mean = sum(defense) / size
        attack = [value - attack_mean for value in attack]
        defense = [value - defense_mean for value in defense]
    if not all(math.isfinite(value) for value in attack + defense) or not math.isfinite(home):
        return None
    return {
        "homeAdvantage": math.exp(home),
        "teams": {
            team_id: {
                "attack": attack[index[team_id]],
                "defense": defense[index[team_id]],
                "played": appearances[index[team_id]],
            }
            for team_id in teams
        },
    }


def season_lambdas(model: dict | None, home_id: int, away_id: int) -> tuple[float, float] | None:
    if not model:
        return None
    home = model["teams"].get(home_id)
    away = model["teams"].get(away_id)
    if not home or not away:
        return None
    if home["played"] < MIN_MATCHES or away["played"] < MIN_MATCHES:
        return None
    lam_home = math.exp(math.log(model["homeAdvantage"]) + home["attack"] + away["defense"])
    lam_away = math.exp(away["attack"] + home["defense"])
    if not math.isfinite(lam_home) or not math.isfinite(lam_away):
        return None
    return lam_home, lam_away


def _clamp(value: float) -> float:
    return min(4.5, max(0.15, value))


def _fmt(value: float | None) -> str:
    if value is None:
        return "información no disponible"
    return f"{value:.2f}"


POSITION_IMPACT = {
    "Goalkeeper": {"attack": 0.0, "defense": 0.055},
    "Defence": {"attack": 0.015, "defense": 0.04},
    "Defender": {"attack": 0.015, "defense": 0.04},
    "Midfield": {"attack": 0.03, "defense": 0.025},
    "Midfielder": {"attack": 0.03, "defense": 0.025},
    "Offence": {"attack": 0.05, "defense": 0.01},
    "Attacker": {"attack": 0.05, "defense": 0.01},
    "Forward": {"attack": 0.05, "defense": 0.01},
}


def lineup_factors(squad: list[dict], unavailable_ids: set[int] | None) -> dict:
    """Escenario de alineación: jugadores fuera bajan ataque/defensa del equipo."""
    unavailable = unavailable_ids or set()
    attack_penalty = 0.0
    defense_penalty = 0.0
    removed = []
    for player in squad:
        player_id = player.get("id")
        if player_id not in unavailable:
            continue
        impact = POSITION_IMPACT.get(player.get("position") or "", {"attack": 0.025, "defense": 0.02})
        attack_penalty += impact["attack"]
        defense_penalty += impact["defense"]
        removed.append(
            {
                "id": player_id,
                "name": player.get("name"),
                "position": player.get("position"),
                "positionLabel": player.get("positionLabel"),
                "attackImpact": impact["attack"],
                "defenseImpact": impact["defense"],
            }
        )
    attack_penalty = min(attack_penalty, 0.28)
    defense_penalty = min(defense_penalty, 0.28)
    return {
        "attack": max(0.72, 1.0 - attack_penalty),
        "defense": max(0.72, 1.0 - defense_penalty),
        "removed": removed,
        "note": (
            "Ajuste de escenario: al marcar un jugador como no disponible se reduce la tasa "
            "ofensiva o defensiva según su posición. No es un parte médico confirmado."
            if removed
            else None
        ),
    }


def build_prediction(
    home_name: str,
    away_name: str,
    home_id: int,
    away_id: int,
    home_rows: list[dict],
    away_rows: list[dict],
    season_matches: list[dict],
    h2h: dict | None,
    kickoff: datetime | None,
    window: int = 10,
    home_lineup: dict | None = None,
    away_lineup: dict | None = None,
) -> dict:
    window = 5 if window <= 5 else 10 if window <= 10 else 20
    home_window_rows = home_rows[:window]
    away_window_rows = away_rows[:window]
    home_form = summarize(home_window_rows)
    away_form = summarize(away_window_rows)
    home_last5 = summarize(home_rows[:5])
    away_last5 = summarize(away_rows[:5])
    home_overall = summarize(home_rows[:10])
    away_overall = summarize(away_rows[:10])
    home_venue = summarize([row for row in home_window_rows if row.get("venue") == "home"])
    away_venue = summarize([row for row in away_window_rows if row.get("venue") == "away"])
    recent = recent_lambdas(home_window_rows, away_window_rows)
    fitted = fit_attack_defense(season_matches)
    season = season_lambdas(fitted, home_id, away_id)
    home_lineup = home_lineup or {"attack": 1.0, "defense": 1.0, "removed": [], "note": None}
    away_lineup = away_lineup or {"attack": 1.0, "defense": 1.0, "removed": [], "note": None}

    base = {
        "model": "Poisson–Dixon-Coles",
        "methodology": METHODOLOGY
        + [
            "En Match Explorer la forma reciente usa la ventana elegida (5, 10 o 20 partidos).",
            "Los cambios de alineación son un escenario: cada jugador no disponible reduce ataque o defensa según su posición, con tope del 28%.",
        ],
        "window": window,
        "features": {
            "home": {
                "last5": home_last5,
                "last10": home_overall,
                "window": home_form,
                "atHome": home_venue,
                "restDays": _rest_days(home_rows, kickoff),
            },
            "away": {
                "last5": away_last5,
                "last10": away_overall,
                "window": away_form,
                "away": away_venue,
                "restDays": _rest_days(away_rows, kickoff),
            },
            "h2h": h2h,
            "injuriesIncluded": False,
            "lineupScenario": {
                "home": home_lineup,
                "away": away_lineup,
            },
        },
        "h2h": h2h,
    }

    if recent is None and season is None:
        return {
            **base,
            "available": False,
            "reason": "Información no disponible: no hay suficientes partidos finalizados para estimar el modelo.",
            "analysis": [
                f"No se calcula una probabilidad para {home_name} contra {away_name} porque uno de los dos equipos no tiene al menos {MIN_MATCHES} resultados con marcador.",
                "El modelo no rellena ese vacío con un porcentaje fijo.",
            ],
        }

    if season and recent:
        lam_home = SEASON_WEIGHT * season[0] + RECENT_WEIGHT * recent[0]
        lam_away = SEASON_WEIGHT * season[1] + RECENT_WEIGHT * recent[1]
        weights = {"season": SEASON_WEIGHT, "recent": RECENT_WEIGHT}
    elif season:
        lam_home, lam_away = season
        weights = {"season": 1.0, "recent": 0.0}
    else:
        assert recent is not None
        lam_home, lam_away = recent
        weights = {"season": 0.0, "recent": 1.0}

    home_rest = _rest_days(home_rows, kickoff)
    away_rest = _rest_days(away_rows, kickoff)
    home_factor, home_rest_label = _rest_factor(home_rest)
    away_factor, away_rest_label = _rest_factor(away_rest)
    # Un jugador local fuera baja el ataque local y endurece menos la defensa local → más goles del visitante.
    lam_home = _clamp(lam_home * home_factor * home_lineup["attack"] / max(away_lineup["defense"], 0.72))
    lam_away = _clamp(lam_away * away_factor * away_lineup["attack"] / max(home_lineup["defense"], 0.72))

    matrix = score_matrix(lam_home, lam_away)
    if not matrix:
        return {
            **base,
            "available": False,
            "reason": "Información no disponible: el modelo no pudo construir una distribución de marcadores.",
            "analysis": ["No hay una distribución válida con los datos recibidos."],
        }

    p_home = sum(probability for home_goals, away_goals, probability in matrix if home_goals > away_goals)
    p_draw = sum(probability for home_goals, away_goals, probability in matrix if home_goals == away_goals)
    p_away = sum(probability for home_goals, away_goals, probability in matrix if home_goals < away_goals)
    probabilities = round_percentages({"home": p_home, "draw": p_draw, "away": p_away})
    over = sum(probability for home_goals, away_goals, probability in matrix if home_goals + away_goals >= 3)
    under = sum(probability for home_goals, away_goals, probability in matrix if home_goals + away_goals <= 2)
    totals = round_percentages({"over": over, "under": under})
    both_yes = sum(probability for home_goals, away_goals, probability in matrix if home_goals > 0 and away_goals > 0)
    both = round_percentages({"yes": both_yes, "no": 1 - both_yes})
    ranking = sorted(matrix, key=lambda item: item[2], reverse=True)[:5]
    scorelines = [
        {"home": home_goals, "away": away_goals, "probability": round(probability * 100, 1)}
        for home_goals, away_goals, probability in ranking
    ]

    sample_home = home_form["n"]
    sample_away = away_form["n"]
    if season and sample_home >= 8 and sample_away >= 8:
        confidence = "alta"
    elif sample_home >= 5 and sample_away >= 5:
        confidence = "media"
    else:
        confidence = "baja"

    favorite = max(probabilities, key=probabilities.get)
    favorite_label = {
        "home": f"la victoria de {home_name}",
        "draw": "el empate",
        "away": f"la victoria de {away_name}",
    }[favorite]
    weight_text = (
        f"La tasa combina {int(weights['season'] * 100)}% del modelo de temporada y {int(weights['recent'] * 100)}% de la forma de los últimos {window} partidos."
        if weights["season"] and weights["recent"]
        else (
            "La tasa sale solo del modelo de temporada porque la forma reciente no tiene suficientes partidos."
            if weights["season"]
            else f"La tasa sale solo de la forma de los últimos {window} partidos porque la competición no tiene una muestra suficiente para el ajuste de temporada."
        )
    )
    analysis = [
        f"La mayor probabilidad es {favorite_label}: {probabilities['home']}% local, {probabilities['draw']}% empate y {probabilities['away']}% visita. El modelo espera {lam_home:.2f} goles de {home_name} y {lam_away:.2f} de {away_name}.",
        f"{home_name} suma {home_form['points']} puntos en sus últimos {home_form['n']} partidos (ventana {window}). {away_name} suma {away_form['points']} de {away_form['n']}.",
        f"Rendimiento del local en casa: {_fmt(home_venue['gf'])} goles a favor y {_fmt(home_venue['ga'])} en contra"
        + (f" en {home_venue['n']} partidos." if home_venue["n"] else ". Información no disponible para una muestra en casa.")
        + f" El visitante fuera: {_fmt(away_venue['gf'])} a favor y {_fmt(away_venue['ga'])} en contra"
        + (f" en {away_venue['n']} partidos." if away_venue["n"] else ". Información no disponible para una muestra como visitante."),
        weight_text,
    ]
    if home_lineup.get("removed") or away_lineup.get("removed"):
        home_out = ", ".join(item["name"] for item in home_lineup.get("removed") or []) or "ninguno"
        away_out = ", ".join(item["name"] for item in away_lineup.get("removed") or []) or "ninguno"
        analysis.append(
            f"Escenario de alineación: fuera del local {home_out}; fuera del visitante {away_out}. "
            f"Factores aplicados local ataque×{home_lineup['attack']:.2f} defensa×{home_lineup['defense']:.2f}, "
            f"visita ataque×{away_lineup['attack']:.2f} defensa×{away_lineup['defense']:.2f}."
        )
    else:
        analysis.append(
            "No hay reportes médicos ni de suspensiones en la API. Sin jugadores marcados como no disponibles, la alineación no altera el pronóstico base."
        )
    if h2h and h2h.get("available") and h2h.get("played"):
        analysis.append(
            f"En {h2h['played']} enfrentamientos disponibles, {home_name} ganó {h2h['homeWins']}, empató {h2h['draws']} y perdió {h2h['awayWins']}. Ese historial se muestra como contexto y no modifica la tasa de goles."
        )
    else:
        analysis.append("Historial directo: información no disponible. No se usa en la tasa de goles.")
    if home_rest_label == "corto":
        analysis.append(f"{home_name} jugó hace {home_rest} días, así que su tasa ofensiva se reduce un 3%.")
    elif home_rest_label == "largo":
        analysis.append(f"{home_name} lleva {home_rest} días sin jugar, así que su tasa ofensiva sube un 2%.")
    if away_rest_label == "corto":
        analysis.append(f"{away_name} jugó hace {away_rest} días, así que su tasa ofensiva se reduce un 3%.")
    elif away_rest_label == "largo":
        analysis.append(f"{away_name} lleva {away_rest} días sin jugar, así que su tasa ofensiva sube un 2%.")
    analysis.append("Estas cifras son probabilidades del modelo, no un resultado seguro.")

    return {
        **base,
        "available": True,
        "reason": None,
        "confidence": confidence,
        "weights": weights,
        "lambdas": {"home": round(lam_home, 2), "away": round(lam_away, 2)},
        "probabilities": probabilities,
        "overUnder": {"line": 2.5, "over": totals["over"], "under": totals["under"]},
        "btts": {"yes": both["yes"], "no": both["no"]},
        "scorelines": scorelines,
        "expectedGoals": {
            "home": round(lam_home, 2),
            "away": round(lam_away, 2),
            "label": "Goles esperados del modelo (λ). No es el xG oficial del partido.",
        },
        "analysis": analysis,
        "sample": {
            "homeMatches": sample_home,
            "awayMatches": sample_away,
            "seasonMatches": len(season_matches),
            "seasonModel": season is not None,
            "window": window,
        },
        "lineup": {"home": home_lineup, "away": away_lineup},
    }
