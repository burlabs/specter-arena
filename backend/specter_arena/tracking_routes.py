from __future__ import annotations

import asyncio
import importlib
import re
import time
from collections.abc import Sequence
from typing import TYPE_CHECKING

from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import BaseRoute, Route

from .proxy_auth import CONTRACT_VERSION, signed
from .specter_routes import NOSNIFF, capped

if TYPE_CHECKING:
    from .store.tracking import TrackingRow

MAX_NAME_CHARS = 128
MAX_ITEMS = 500  # the store reads one more, to know the list was cut
_BINDING_ID = re.compile(r"bnd_[0-9a-f]{24}")


def tracking_wire(rows: Sequence[TrackingRow], as_of_ms: int) -> dict[str, object]:
    """The `tracking.v1` body: the bots that are untracked or gone from Crew, `MAX_ITEMS` at most,
    `truncated` when the store found more. No Crew identifier."""
    return {
        "contractVersion": CONTRACT_VERSION,
        "asOfMs": as_of_ms,
        "items": [
            {
                "bindingId": row.binding_id,
                "displayName": row.display_name[:MAX_NAME_CHARS] if row.display_name else None,
                "tracked": row.tracked,
                "sinceMs": row.since_ms,
                "goneFromCrew": row.gone,
            }
            for row in rows[:MAX_ITEMS]
        ],
        "truncated": len(rows) > MAX_ITEMS,
    }


def _error(code: str, status: int) -> JSONResponse:
    body = {"contractVersion": CONTRACT_VERSION, "error": code}
    return JSONResponse(body, status_code=status, headers=NOSNIFF)


async def _answer(request: Request, change: str | None) -> Response:
    """Apply `change` to the bot named by the path, if any, and answer the whole list. The request
    body is never read: the path is the only identity. Unknown and malformed ids answer alike."""
    runtime = request.app.state.store_runtime
    store = None if runtime.probe_on else runtime.store
    if store is None:
        return _error("store_not_ready", 503)
    # Lazy: keeps `import backend.app` free of sqlite3 and the store package.
    api = importlib.import_module(".store", __package__)
    tracking = importlib.import_module(".store.tracking", __package__)
    now_ms = int(time.time() * 1000)
    try:
        if change is not None:
            binding_id = request.path_params["binding_id"]
            if _BINDING_ID.fullmatch(binding_id) is None:
                return _error("unknown_binding", 404)
            await asyncio.to_thread(getattr(tracking, change), store, binding_id, now_ms)
        rows = await asyncio.to_thread(tracking.tracking_list, store)
    except api.UnknownBinding:
        return _error("unknown_binding", 404)
    except api.StoreError:
        return _error("store_unavailable", 503)
    return JSONResponse(tracking_wire(rows, now_ms), headers=NOSNIFF)


@signed
async def get_tracking(request: Request) -> Response:
    return await _answer(request, None)


@capped
@signed
async def post_untrack(request: Request) -> Response:
    return await _answer(request, "untrack_bot")


@capped
@signed
async def post_track(request: Request) -> Response:
    return await _answer(request, "track_bot")


def tracking_routes() -> list[BaseRoute]:
    return [
        Route("/api/tracking", get_tracking, methods=["GET"]),
        Route("/api/roster/{binding_id}/untrack", post_untrack, methods=["POST"]),
        Route("/api/roster/{binding_id}/track", post_track, methods=["POST"]),
    ]
