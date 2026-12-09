from __future__ import annotations

import json
import unicodedata
from pathlib import Path


def fold(value: str | None) -> str:
    text = unicodedata.normalize("NFD", value or "")
    return "".join(char for char in text if unicodedata.category(char) != "Mn").lower().strip()


class SearchIndex:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.teams: dict[str, dict] = {}
        self.players: dict[str, dict] = {}
        self.competitions: dict[str, dict] = {}
        self._load()

    def _load(self) -> None:
        if not self.path.exists():
            return
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return
        self.teams = {str(key): value for key, value in (data.get("teams") or {}).items()}
        self.players = {str(key): value for key, value in (data.get("players") or {}).items()}
        self.competitions = {str(key): value for key, value in (data.get("competitions") or {}).items()}

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(
            json.dumps(
                {"teams": self.teams, "players": self.players, "competitions": self.competitions},
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )

    def add_team(self, team: dict | None, country: str | None = None) -> None:
        if not team or not team.get("id"):
            return
        self.teams[str(team["id"])] = {
            "id": team["id"],
            "name": team.get("name"),
            "shortName": team.get("shortName") or team.get("name"),
            "tla": team.get("tla"),
            "crest": team.get("crest"),
            "country": country or team.get("country"),
        }

    def add_player(self, player: dict | None, team: dict | None = None) -> None:
        if not player or not player.get("id") or not player.get("name"):
            return
        self.players[str(player["id"])] = {
            "id": player["id"],
            "name": player.get("name"),
            "positionLabel": player.get("positionLabel"),
            "nationality": player.get("nationality"),
            "team": team,
        }

    def add_competition(self, competition: dict | None) -> None:
        if not competition or not competition.get("code"):
            return
        self.competitions[str(competition["code"])] = {
            "id": competition.get("id"),
            "code": competition.get("code"),
            "name": competition.get("name"),
            "emblem": competition.get("emblem"),
        }

    def search(self, query: str, limit: int = 8) -> dict:
        needle = fold(query)
        if len(needle) < 2:
            return {"query": query, "teams": [], "players": [], "competitions": []}

        def ranked(items: list[dict], fields: list[str]) -> list[dict]:
            scored: list[tuple[int, dict]] = []
            for item in items:
                best = None
                for field in fields:
                    folded = fold(str(item.get(field) or ""))
                    if folded.startswith(needle):
                        rank = 0
                    elif needle in folded:
                        rank = 1
                    else:
                        continue
                    best = rank if best is None else min(best, rank)
                if best is not None:
                    scored.append((best, item))
            scored.sort(key=lambda pair: (pair[0], fold(str(pair[1].get("name") or pair[1].get("code") or ""))))
            return [item for _, item in scored[:limit]]

        return {
            "query": query,
            "teams": ranked(list(self.teams.values()), ["name", "shortName", "tla"]),
            "players": ranked(list(self.players.values()), ["name"]),
            "competitions": ranked(list(self.competitions.values()), ["name", "code"]),
        }
