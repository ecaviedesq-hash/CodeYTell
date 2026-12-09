from __future__ import annotations

import asyncio
import logging
from urllib.parse import urlencode

import httpx

from .cache import DiskCache, RateLimiter

logger = logging.getLogger("codeytell.football")


class UpstreamError(RuntimeError):
    pass


class NotFoundError(LookupError):
    pass


class FootballClient:
    def __init__(self, base: str, token: str, cache: DiskCache) -> None:
        self.base = base.rstrip("/")
        self.token = token
        self.cache = cache
        self.limiter = RateLimiter(8)
        self.http: httpx.AsyncClient | None = None

    async def start(self) -> None:
        self.http = httpx.AsyncClient(
            timeout=25,
            headers={
                "X-Auth-Token": self.token,
                "User-Agent": "CodeYTell/1.0",
            },
        )

    async def close(self) -> None:
        if self.http is not None:
            await self.http.aclose()

    async def get(self, path: str, params: dict | None = None, ttl: int = 60):
        clean = {key: value for key, value in (params or {}).items() if value is not None}
        key = path + "?" + urlencode(sorted((str(k), str(v)) for k, v in clean.items()))
        cached = await self.cache.get(key)
        if cached is not None:
            return cached
        data = await self._request(path, clean)
        await self.cache.set(key, data, ttl)
        return data

    async def _request(self, path: str, params: dict):
        if not self.token:
            raise UpstreamError("Falta FOOTBALL_API_TOKEN en el entorno del servidor.")
        if self.http is None:
            raise UpstreamError("El cliente de fútbol no está iniciado.")
        url = f"{self.base}/{path.lstrip('/')}"
        response = await self._send(url, params)
        if response.status_code == 429:
            reset = int(response.headers.get("X-RequestCounter-Reset", "8") or 8)
            logger.warning("Límite de football-data.org. Espera %ss", reset)
            await asyncio.sleep(reset + 0.2)
            response = await self._send(url, params)
        if response.status_code == 404:
            raise NotFoundError(path)
        if response.status_code >= 400:
            logger.error("football-data.org %s %s", response.status_code, path)
            raise UpstreamError("No se pudo consultar football-data.org.")
        return response.json()

    async def _send(self, url: str, params: dict) -> httpx.Response:
        await self.limiter.acquire()
        assert self.http is not None
        return await self.http.get(url, params=params)
