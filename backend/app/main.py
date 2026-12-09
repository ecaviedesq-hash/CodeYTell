from __future__ import annotations

import asyncio
import logging
import re
from contextlib import asynccontextmanager
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .cache import DiskCache
from .config import (
    ALLOWED_ORIGINS,
    CACHE_DIR,
    FOOTBALL_API_BASE,
    FOOTBALL_API_TOKEN,
    INDEX_PATH,
    STORE_PATH,
    SUPABASE_KEY,
    SUPABASE_URL,
    TIMEZONE,
)
from .football import FootballClient, NotFoundError, UpstreamError
from .index import SearchIndex
from .service import FootballService
from .store import Store

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
logger = logging.getLogger("Pelototal")
CLIENT_RE = re.compile(r"^[A-Za-z0-9-]{8,64}$")


class FavoriteIn(BaseModel):
    entityType: str
    entityId: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=120)
    crest: str | None = None
    meta: dict = {}


class HistoryIn(BaseModel):
    entityType: str = Field(min_length=1, max_length=32)
    entityId: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=160)
    href: str = Field(min_length=1, max_length=200)


@asynccontextmanager
async def lifespan(app: FastAPI):
    cache = DiskCache(CACHE_DIR)
    client = FootballClient(FOOTBALL_API_BASE, FOOTBALL_API_TOKEN, cache)
    store = Store(STORE_PATH, SUPABASE_URL, SUPABASE_KEY)
    service = FootballService(client, SearchIndex(INDEX_PATH))
    await client.start()
    await store.init()
    app.state.client = client
    app.state.store = store
    app.state.service = service
    warmer = asyncio.create_task(service.warm())
    logger.info("Pelototal listo. Supabase: %s. Favoritos: %s", store.status(), store.storage())
    yield
    warmer.cancel()
    await client.close()
    await store.close()


app = FastAPI(title="Pelototal", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS or ["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_origin_regex=r"https://.*\.(vercel\.app|trycloudflare\.com)$",
    allow_methods=["*"],
    allow_headers=["*"],
)


def service(request: Request) -> FootballService:
    return request.app.state.service


def store(request: Request) -> Store:
    return request.app.state.store


def client_id(request: Request) -> str:
    value = request.headers.get("x-client-id", "")
    if not CLIENT_RE.match(value):
        raise HTTPException(status_code=400, detail="Identificador de cliente inválido.")
    return value


def parse_day(value: str | None) -> str:
    if not value:
        return datetime.now(ZoneInfo(TIMEZONE)).date().isoformat()
    try:
        return datetime.fromisoformat(value).date().isoformat()
    except ValueError as error:
        raise HTTPException(status_code=400, detail="Fecha inválida.") from error


def translate(error: Exception) -> HTTPException:
    if isinstance(error, NotFoundError):
        return HTTPException(status_code=404, detail="No se encontró esa información en football-data.org.")
    if isinstance(error, UpstreamError):
        return HTTPException(status_code=502, detail=str(error))
    logger.exception("Error inesperado")
    return HTTPException(status_code=500, detail="No se pudo completar la consulta.")


@app.get("/api/health")
async def health(request: Request):
    current = store(request)
    return {
        "ok": True,
        "app": "Pelototal",
        "footballConfigured": bool(FOOTBALL_API_TOKEN),
        "dataSource": "football-data.org",
        "supabase": current.status(),
        "favoritesStorage": current.storage(),
        "timezone": TIMEZONE,
    }


@app.get("/api/dashboard")
async def dashboard(request: Request, date: str | None = None):
    try:
        return await service(request).dashboard(parse_day(date))
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/matches/{match_id}")
async def match_detail(match_id: int, request: Request):
    try:
        return await service(request).match(match_id)
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/matches/{match_id}/prediction")
async def match_prediction(match_id: int, request: Request, window: int = 10):
    try:
        return await service(request).prediction(match_id, window=window)
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


class ExplorerIn(BaseModel):
    window: int = 10
    unavailableHome: list[int] = []
    unavailableAway: list[int] = []


@app.get("/api/matches/{match_id}/explorer")
async def match_explorer_get(
    match_id: int,
    request: Request,
    window: int = 10,
    unavailableHome: str = "",
    unavailableAway: str = "",
):
    def parse_ids(raw: str) -> list[int]:
        ids = []
        for part in raw.split(","):
            part = part.strip()
            if not part:
                continue
            try:
                ids.append(int(part))
            except ValueError:
                continue
        return ids

    try:
        return await service(request).explorer(
            match_id,
            window=window,
            unavailable_home=parse_ids(unavailableHome),
            unavailable_away=parse_ids(unavailableAway),
        )
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.post("/api/matches/{match_id}/explorer")
async def match_explorer_post(match_id: int, body: ExplorerIn, request: Request):
    try:
        return await service(request).explorer(
            match_id,
            window=body.window,
            unavailable_home=body.unavailableHome,
            unavailable_away=body.unavailableAway,
        )
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/matches/{match_id}/h2h")
async def match_h2h(match_id: int, request: Request):
    try:
        return await service(request).h2h(match_id)
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/teams/{team_id}")
async def team_detail(team_id: int, request: Request):
    try:
        return await service(request).team(team_id)
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/teams/{team_id}/availability")
async def team_availability(team_id: int, request: Request):
    try:
        return await service(request).availability(team_id)
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/players/{player_id}")
async def player_detail(player_id: int, request: Request, team: int | None = None):
    try:
        return await service(request).player(player_id, team)
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/competitions")
async def competitions(request: Request):
    try:
        return {"competitions": await service(request).competitions(), "source": "football-data.org"}
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/competitions/{code}")
async def competition_detail(code: str, request: Request):
    try:
        return await service(request).competition(code)
    except (NotFoundError, UpstreamError) as error:
        raise translate(error) from error


@app.get("/api/search")
async def search(request: Request, q: str = ""):
    return service(request).search(q.strip())


@app.get("/api/favorites")
async def list_favorites(request: Request):
    return {"favorites": await store(request).favorites(client_id(request))}


@app.post("/api/favorites")
async def create_favorite(body: FavoriteIn, request: Request):
    if body.entityType not in {"team", "player"}:
        raise HTTPException(status_code=400, detail="Tipo de favorito inválido.")
    return await store(request).add_favorite(client_id(request), body.model_dump())


@app.delete("/api/favorites/{entity_type}/{entity_id}")
async def delete_favorite(entity_type: str, entity_id: str, request: Request):
    if entity_type not in {"team", "player"}:
        raise HTTPException(status_code=400, detail="Tipo de favorito inválido.")
    await store(request).remove_favorite(client_id(request), entity_type, entity_id)
    return {"ok": True}


@app.get("/api/history")
async def list_history(request: Request):
    return {"history": await store(request).history(client_id(request))}


@app.post("/api/history")
async def create_history(body: HistoryIn, request: Request):
    if not body.href.startswith("/") or body.href.startswith("//"):
        raise HTTPException(status_code=400, detail="Enlace inválido.")
    return await store(request).add_history(client_id(request), body.model_dump())
