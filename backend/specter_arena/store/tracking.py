"""Untrack bots (FP-70): stop or resume following a bot, and note bots Crew no longer lists.

Only an owner request calls `untrack_bot` or `track_bot`; nothing here or in the collector untracks
a bot by itself. XP, hero, tasks and history are never changed: untracking ends what is running,
hides the bot from the reads and makes `ingest` refuse its observations.
"""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from .errors import StoreUsageError, UnknownBinding
from .fold import UNTRACKED, FoldObs
from .guard import translate_errors
from .projection import apply_observation
from .runs import bump_revision
from .store import Store
from .tasks import sweep_guarded
from .tracking_change import newest_change
from .validate import is_time_ms

TRACKED = "tracked"
OWNER_SOURCE = "owner"
MAX_TRACKING = 500
# "Gone from Crew" needs trusted lists at least this far apart that all leave the bot out.
GONE_AFTER_MS = 600_000


@dataclass(frozen=True, slots=True)
class TrackingRow:
    binding_id: str
    display_name: str | None
    tracked: bool
    since_ms: int
    gone: bool


def _change(store: Store, binding_id: str, state: str, now_ms: int) -> bool:
    """Write `state` unless it already holds; True when it changed. One write transaction."""
    if not isinstance(binding_id, str):
        raise StoreUsageError("binding_id must be a string")
    if not is_time_ms(now_ms):
        raise StoreUsageError("time")
    with translate_errors(), store.write() as conn:
        bound = conn.execute(
            "SELECT dm_key FROM bot_binding WHERE binding_id = ?", (binding_id,)
        ).fetchone()
        if bound is None:
            raise UnknownBinding
        last = newest_change(conn, binding_id)
        if state == (TRACKED if last is None else last.state):
            return False
        at_ms = now_ms if last is None else max(now_ms, last.since_ms)
        if state == UNTRACKED:
            _end_open_work(conn, binding_id, str(bound[0]), at_ms)
        conn.execute(
            "INSERT INTO bot_tracking (binding_id, state, since_ms, after_seq)"
            " VALUES (?, ?, ?, (SELECT COALESCE(max(seq), 0) FROM observation))",
            (binding_id, state, at_ms),
        )
        bump_revision(conn)
        if state == UNTRACKED:
            sweep_guarded(conn, at_ms)
        return True


def _end_open_work(conn: sqlite3.Connection, binding_id: str, dm_key: str, at_ms: int) -> None:
    """Store the `untracked` marker and fold it. It is an ordinary observation, so a projection
    rebuild ends the same attempts and waits at the same place."""
    cursor = conn.execute(
        "INSERT INTO observation (binding_id, kind, event_type, source, slot_key, received_at_ms,"
        " origin, contract_version, payload) VALUES (?, 'event', ?, ?, ?, ?, 'live', 1, '{}')",
        (binding_id, UNTRACKED, OWNER_SOURCE, dm_key, at_ms),
    )
    marker = FoldObs(
        seq=int(cursor.lastrowid or 0),
        binding_id=binding_id,
        dm_key=dm_key,
        slot_key=dm_key,
        kind="event",
        event_type=UNTRACKED,
        turn=None,
        turn_gen=None,
        received_at_ms=at_ms,
        fact_digest=None,
        payload={},
    )
    apply_observation(conn, marker)
    # Liveness of the chats as last seen; the first frame after "Track again" writes it anew.
    conn.execute("DELETE FROM slot_seen WHERE binding_id = ?", (binding_id,))


def untrack_bot(store: Store, binding_id: str, now_ms: int) -> bool:
    """Stop following a bot. False when it was untracked already. Raises `UnknownBinding`."""
    return _change(store, binding_id, UNTRACKED, now_ms)


def track_bot(store: Store, binding_id: str, now_ms: int) -> bool:
    """Follow a bot again. False when it was tracked already. Raises `UnknownBinding`."""
    return _change(store, binding_id, TRACKED, now_ms)


_LIST_SQL = """
SELECT b.binding_id,
  (SELECT COALESCE(NULLIF(r.display_name, ''), r.name) FROM bot_display_revision r
     WHERE r.binding_id = b.binding_id ORDER BY r.revision_no DESC LIMIT 1),
  u.since_ms, m.first_ms
FROM bot_binding b
LEFT JOIN untracked_bot u ON u.binding_id = b.binding_id
LEFT JOIN bot_missing m ON m.binding_id = b.binding_id AND m.last_ms - m.first_ms >= :after
WHERE u.binding_id IS NOT NULL OR m.binding_id IS NOT NULL
ORDER BY b.binding_seq LIMIT :n
"""


def tracking_list(store: Store) -> tuple[TrackingRow, ...]:
    """The bots that are untracked or gone from Crew, oldest binding first, at most
    `MAX_TRACKING` + 1: the extra row tells the wire the list was cut. `since_ms` is the untrack
    time, or for a tracked bot the first trusted list that left it out."""
    with translate_errors(), store.read() as conn:
        rows = conn.execute(_LIST_SQL, {"after": GONE_AFTER_MS, "n": MAX_TRACKING + 1}).fetchall()
    return tuple(
        TrackingRow(
            binding_id=str(row[0]),
            display_name=None if row[1] is None else str(row[1]),
            tracked=row[2] is None,
            since_ms=int(row[3] if row[2] is None else row[2]),
            gone=row[3] is not None,
        )
        for row in rows
    )
