from __future__ import annotations

import asyncio
import hashlib
import json
import time
from pathlib import Path


class DiskCache:
    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.folder.mkdir(parents=True, exist_ok=True)
        self.mem: dict[str, dict] = {}
        self.lock = asyncio.Lock()

    def _path(self, key: str) -> Path:
        digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:32]
        return self.folder / f"{digest}.json"

    async def get(self, key: str):
        async with self.lock:
            item = self.mem.get(key)
            if item is None:
                path = self._path(key)
                if path.exists():
                    try:
                        item = json.loads(path.read_text(encoding="utf-8"))
                        self.mem[key] = item
                    except (OSError, json.JSONDecodeError):
                        return None
            if not item or item.get("exp", 0) < time.time():
                return None
            return item.get("data")

    async def set(self, key: str, data, ttl: int) -> None:
        item = {"exp": time.time() + ttl, "data": data}
        async with self.lock:
            self.mem[key] = item
            self._path(key).write_text(json.dumps(item), encoding="utf-8")


class RateLimiter:
    def __init__(self, per_minute: int = 8) -> None:
        self.per_minute = per_minute
        self.times: list[float] = []
        self.lock = asyncio.Lock()

    async def acquire(self) -> None:
        while True:
            async with self.lock:
                now = time.monotonic()
                self.times = [stamp for stamp in self.times if now - stamp < 60]
                if len(self.times) < self.per_minute:
                    self.times.append(now)
                    return
                wait = 60 - (now - self.times[0]) + 0.05
            await asyncio.sleep(max(wait, 0.05))
