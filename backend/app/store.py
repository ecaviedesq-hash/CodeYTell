from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from pathlib import Path

import httpx

logger = logging.getLogger("Pelototal.store")


class Store:
    """Favoritos e historial. Usa Supabase si las tablas existen y, si no, un archivo local."""

    def __init__(self, path: Path, url: str, key: str) -> None:
        self.path = path
        self.url = url
        self.key = key
        self.remote = False
        self.http: httpx.AsyncClient | None = None
        self.lock = asyncio.Lock()
        self.data = {"clients": {}}
        self._load()

    def _load(self) -> None:
        if not self.path.exists():
            return
        try:
            self.data = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            self.data = {"clients": {}}
        self.data.setdefault("clients", {})

    def _write(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self.data), encoding="utf-8")

    def _bucket(self, client_id: str) -> dict:
        clients = self.data.setdefault("clients", {})
        bucket = clients.setdefault(client_id, {"favorites": [], "history": []})
        bucket.setdefault("favorites", [])
        bucket.setdefault("history", [])
        return bucket

    async def init(self) -> None:
        self.http = httpx.AsyncClient(timeout=15)
        if not self.url or not self.key:
            self.remote = False
            return
        try:
            response = await self.http.get(
                f"{self.url}/rest/v1/favorites",
                params={"select": "id", "limit": "1"},
                headers={"apikey": self.key},
            )
            self.remote = response.status_code == 200
        except httpx.HTTPError:
            self.remote = False

    async def close(self) -> None:
        if self.http is not None:
            await self.http.aclose()

    def status(self) -> str:
        if not self.url or not self.key:
            return "unconfigured"
        return "connected" if self.remote else "table_missing"

    def storage(self) -> str:
        return "supabase" if self.remote else "local-file"

    async def favorites(self, client_id: str) -> list[dict]:
        if self.remote:
            rows = await self._get("favorites", {"client_id": f"eq.{client_id}", "select": "*", "order": "created_at.desc"})
            if rows is not None:
                return [self._favorite_from_row(row) for row in rows]
        async with self.lock:
            return list(self._bucket(client_id)["favorites"])

    async def add_favorite(self, client_id: str, item: dict) -> dict:
        stored = {
            "entityType": item["entityType"],
            "entityId": str(item["entityId"]),
            "name": item["name"],
            "crest": item.get("crest"),
            "meta": item.get("meta") or {},
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
        async with self.lock:
            bucket = self._bucket(client_id)
            bucket["favorites"] = [
                current
                for current in bucket["favorites"]
                if not (current["entityType"] == stored["entityType"] and current["entityId"] == stored["entityId"])
            ]
            bucket["favorites"].insert(0, stored)
            self._write()
        if self.remote:
            await self._upsert_favorite(client_id, stored)
        return stored

    async def remove_favorite(self, client_id: str, entity_type: str, entity_id: str) -> None:
        async with self.lock:
            bucket = self._bucket(client_id)
            bucket["favorites"] = [
                current
                for current in bucket["favorites"]
                if not (current["entityType"] == entity_type and current["entityId"] == entity_id)
            ]
            self._write()
        if self.remote and self.http is not None:
            await self.http.delete(
                f"{self.url}/rest/v1/favorites",
                params={
                    "client_id": f"eq.{client_id}",
                    "entity_type": f"eq.{entity_type}",
                    "entity_id": f"eq.{entity_id}",
                },
                headers={"apikey": self.key},
            )

    async def history(self, client_id: str) -> list[dict]:
        if self.remote:
            rows = await self._get(
                "view_history",
                {"client_id": f"eq.{client_id}", "select": "*", "order": "viewed_at.desc", "limit": "30"},
            )
            if rows is not None:
                return [self._history_from_row(row) for row in rows]
        async with self.lock:
            return list(self._bucket(client_id)["history"])[:30]

    async def add_history(self, client_id: str, item: dict) -> dict:
        stored = {
            "entityType": item["entityType"],
            "entityId": str(item["entityId"]),
            "title": item["title"],
            "href": item["href"],
            "viewedAt": datetime.now(timezone.utc).isoformat(),
        }
        async with self.lock:
            bucket = self._bucket(client_id)
            bucket["history"] = [current for current in bucket["history"] if current.get("href") != stored["href"]]
            bucket["history"].insert(0, stored)
            bucket["history"] = bucket["history"][:30]
            self._write()
        if self.remote and self.http is not None:
            await self.http.post(
                f"{self.url}/rest/v1/view_history",
                headers={**self._headers(), "Prefer": "return=minimal"},
                json={
                    "client_id": client_id,
                    "entity_type": stored["entityType"],
                    "entity_id": stored["entityId"],
                    "title": stored["title"],
                    "href": stored["href"],
                },
            )
        return stored

    def _headers(self) -> dict:
        return {"apikey": self.key, "Content-Type": "application/json"}

    async def _get(self, table: str, params: dict) -> list[dict] | None:
        if self.http is None:
            return None
        try:
            response = await self.http.get(
                f"{self.url}/rest/v1/{table}",
                params=params,
                headers={"apikey": self.key},
            )
            if response.status_code != 200:
                return None
            return response.json()
        except httpx.HTTPError:
            logger.exception("No se pudo leer %s en Supabase", table)
            return None

    async def _upsert_favorite(self, client_id: str, item: dict) -> None:
        if self.http is None:
            return
        try:
            await self.http.post(
                f"{self.url}/rest/v1/favorites",
                params={"on_conflict": "client_id,entity_type,entity_id"},
                headers={**self._headers(), "Prefer": "resolution=merge-duplicates,return=minimal"},
                json={
                    "client_id": client_id,
                    "entity_type": item["entityType"],
                    "entity_id": item["entityId"],
                    "name": item["name"],
                    "crest": item.get("crest"),
                    "meta": item.get("meta") or {},
                },
            )
        except httpx.HTTPError:
            logger.exception("No se pudo guardar el favorito en Supabase")

    @staticmethod
    def _favorite_from_row(row: dict) -> dict:
        return {
            "entityType": row.get("entity_type"),
            "entityId": str(row.get("entity_id")),
            "name": row.get("name"),
            "crest": row.get("crest"),
            "meta": row.get("meta") or {},
            "createdAt": row.get("created_at"),
        }

    @staticmethod
    def _history_from_row(row: dict) -> dict:
        return {
            "entityType": row.get("entity_type"),
            "entityId": str(row.get("entity_id")),
            "title": row.get("title"),
            "href": row.get("href"),
            "viewedAt": row.get("viewed_at"),
        }
