from __future__ import annotations

import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.model import build_prediction, score_matrix


def _match(home: int, away: int, gh: int, ga: int) -> dict:
    return {"homeId": home, "awayId": away, "gh": gh, "ga": ga}


def _row(date: str, gf: int, ga: int, venue: str) -> dict:
    return {"date": date, "gf": gf, "ga": ga, "venue": venue}


def test_matrix_sums_to_one() -> None:
    matrix = score_matrix(1.4, 1.1)
    assert abs(sum(item[2] for item in matrix) - 1) < 1e-9


def test_strong_home_side_is_favorite() -> None:
    season = []
    for _ in range(12):
        season.append(_match(1, 2, 3, 0))
        season.append(_match(2, 1, 0, 2))
        season.append(_match(3, 4, 1, 1))
        season.append(_match(4, 3, 1, 0))
    home_rows = [_row(f"2026-11-{day:02d}T20:00:00Z", 3, 0, "home") for day in range(1, 9)]
    away_rows = [_row(f"2026-11-{day:02d}T20:00:00Z", 0, 2, "away") for day in range(1, 9)]
    result = build_prediction(
        "Fuerte",
        "Débil",
        1,
        2,
        home_rows,
        away_rows,
        season,
        {"available": True, "played": 4, "homeWins": 3, "draws": 1, "awayWins": 0},
        datetime(2026, 12, 9, tzinfo=timezone.utc),
    )
    assert result["available"] is True
    assert result["probabilities"]["home"] > result["probabilities"]["away"]
    assert abs(sum(result["probabilities"].values()) - 100) < 0.11
    assert result["lambdas"]["home"] > result["lambdas"]["away"]


def test_insufficient_sample_has_no_percentages() -> None:
    result = build_prediction(
        "A",
        "B",
        1,
        2,
        [_row("2026-12-01T20:00:00Z", 1, 0, "home")],
        [],
        [],
        None,
        datetime(2026, 12, 9, tzinfo=timezone.utc),
    )
    assert result["available"] is False
    assert "probabilities" not in result
    assert "Información no disponible" in result["reason"]


if __name__ == "__main__":
    test_matrix_sums_to_one()
    test_strong_home_side_is_favorite()
    test_insufficient_sample_has_no_percentages()
    print("model tests ok")
