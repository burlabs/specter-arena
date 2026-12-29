"""Wait episodes (FP-65): when a chat waits on its person for a tool approval or a question.

`wait_step` folds one stored slot row, own chat or helper, into `wait_episode` by
`owed_answer_reason` alone. `fill_waits` refolds every stored row once after migration 0014.
`open_waits` and `waits_between` are the reads; a wait whose chat is not freshly seen under the
store's staleness cut is counted as unknown and never listed as open.
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
from collections.abc import Mapping
from dataclasses import dataclass

from .errors import StoreUsageError
from .fold import UNTRACKED, BotStateRow, FoldObs, fold_event, fold_row
from .guard import translate_errors
from .owed_answer import owed_answer_reason
from .recap import _intervals
from .roster import feed_coverage, staleness_cut
from .store import Store
from .tracking_change import has_table
from .validate import is_time_ms

MAX_WAITS = 200
BOT = "bot"
HELPER = "helper"

_COLUMNS = (
    "wait_id, binding_id, slot_key, source, reason, started_ms, started_seq, ended_ms, ended_seq"
)


@dataclass(frozen=True, slots=True)
class WaitView:
    wait_id: str
    binding_id: str
    slot_key: str
    source: str
    reason: str
    started_ms: int
    ended_ms: int | None
    gap_overlap: bool


@dataclass(frozen=True, slots=True)
class WaitsResult:
    as_of_ms: int
    items: list[WaitView]
    truncated: bool
    unknown_count: int


def wait_id_for(slot_key: str, reason: str, started_seq: int) -> str:
    """`wai_` plus 24 hex of a hash of the stable parts, so a refold keeps every id."""
    text = "|".join((slot_key, reason, str(started_seq)))
    return "wai_" + hashlib.sha256(text.encode("utf-8")).hexdigest()[:24]


def _flag(payload: Mapping[str, bool | int | str], key: str) -> bool | None:
    value = payload.get(key)
    return value if isinstance(value, bool) else None


def reason_of(obs: FoldObs) -> str | None:
    return owed_answer_reason(
        running=_flag(obs.payload, "running"),
        pending_approval=_flag(obs.payload, "pendingApproval"),
        needs_input=_flag(obs.payload, "needsInput"),
    )


def end_waits(conn: sqlite3.Connection, obs: FoldObs) -> None:
    """End every open wait of the bot, its helpers' too: the owner untracked it (FP-70)."""
    if has_table(conn, "wait_episode"):
        conn.execute(
            "UPDATE wait_episode SET ended_ms = max(started_ms, ?), ended_seq = ?"
            " WHERE binding_id = ? AND ended_ms IS NULL",
            (obs.received_at_ms, obs.seq, obs.binding_id),
        )


def wait_step(conn: sqlite3.Connection, obs: FoldObs) -> None:
    """Apply one stored slot row to the open wait of its Bot and chat (the table in design.md):
    nothing, open, end, or end then open. `waitingForInput` and `hasOptions` are never read.

    A store opened on a migration set older than 0014 (tests that migrate an old store) has no
    `wait_episode`; it folds nothing, and the first fill after its upgrade fills it."""
    if not has_table(conn, "wait_episode"):
        return
    reason = reason_of(obs)
    row = conn.execute(
        "SELECT wait_id, reason FROM wait_episode"
        " WHERE binding_id = ? AND slot_key = ? AND ended_ms IS NULL",
        (obs.binding_id, obs.slot_key),
    ).fetchone()
    if row is not None:
        if row[1] == reason:
            return
        conn.execute(
            "UPDATE wait_episode SET ended_ms = ?, ended_seq = ? WHERE wait_id = ?",
            (obs.received_at_ms, obs.seq, row[0]),
        )
    if reason is None:
        return
    conn.execute(
        f"INSERT INTO wait_episode ({_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)",
        (
            wait_id_for(obs.slot_key, reason, obs.seq),
            obs.binding_id,
            obs.slot_key,
            BOT if obs.is_bot_slot else HELPER,
            reason,
            obs.received_at_ms,
            obs.seq,
        ),
    )


_STORED = (
    "SELECT o.seq, o.binding_id, b.dm_key, o.slot_key, o.kind, o.event_type, o.turn,"
    " o.turn_gen, o.received_at_ms, o.fact_digest, o.payload FROM observation o"
    " JOIN bot_binding b ON b.binding_id = o.binding_id ORDER BY o.seq"
)


def fill_owed(conn: sqlite3.Connection) -> bool:
    """True when migration 0014 left the first fill owed."""
    table = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'wait_fill'"
    ).fetchone()
    return table is not None and conn.execute("SELECT 1 FROM wait_fill").fetchone() is not None


def fill_waits(conn: sqlite3.Connection) -> int:
    """Refold every stored observation in `seq` order into `wait_episode` and clear `wait_fill`.

    The caller holds one write transaction, so a crash before the commit leaves the fill owed and
    the next start repeats it. Own-chat staleness is replayed in memory with the projection's own
    `fold_row` and `fold_event`, so a row the projection rejects as stale opens or closes nothing;
    `bot_state` and `attempt` are not touched. Returns the number of rows folded.
    """
    conn.execute("DELETE FROM wait_episode")
    states: dict[str, BotStateRow | None] = {}
    folded = 0
    for row in conn.execute(_STORED).fetchall():
        obs = FoldObs(
            seq=row[0],
            binding_id=row[1],
            dm_key=row[2],
            slot_key=row[3],
            kind=row[4],
            event_type=row[5],
            turn=row[6],
            turn_gen=row[7],
            received_at_ms=row[8],
            fact_digest=row[9],
            payload=json.loads(row[10]),
        )
        if not obs.is_bot_slot:
            if obs.kind == "row-change":
                wait_step(conn, obs)
                folded += 1
            continue
        if obs.event_type == UNTRACKED:
            end_waits(conn, obs)
            states.pop(obs.binding_id, None)
            continue
        previous = states.get(obs.binding_id)
        if obs.kind != "row-change":
            states[obs.binding_id] = fold_event(previous, obs)[0]
            continue
        state = fold_row(previous, obs)
        if state is None:
            continue
        states[obs.binding_id] = state
        wait_step(conn, obs)
        folded += 1
    conn.execute("DELETE FROM wait_fill")
    return folded


def _gap_overlaps(gaps: list[tuple[int, int, str]], start: int, end: int) -> bool:
    return any(s < end and start < e for s, e, _ in gaps)


def _read(conn: sqlite3.Connection, sql: str, params: dict[str, int], as_of_ms: int) -> WaitsResult:
    cut = staleness_cut(feed_coverage(conn, as_of_ms))
    kept: list[tuple[str, str, str, str, str, int, int | None]] = []
    unknown = 0
    truncated = False
    for wait_id, binding_id, slot_key, source, reason, started, ended, seen in conn.execute(
        sql, params
    ):
        if ended is None and (seen is None or int(seen) < cut):
            unknown += 1
            continue
        if len(kept) == MAX_WAITS:
            truncated = True
            continue
        kept.append(
            (
                str(wait_id),
                str(binding_id),
                str(slot_key),
                str(source),
                str(reason),
                int(started),
                None if ended is None else int(ended),
            )
        )
    gaps: list[tuple[int, int, str]] = []
    if kept:
        earliest = min(item[5] for item in kept)
        if earliest < as_of_ms:
            gaps = _intervals(conn, earliest, as_of_ms, as_of_ms)[1]
    items = [
        WaitView(
            wait_id=wait_id,
            binding_id=binding_id,
            slot_key=slot_key,
            source=source,
            reason=reason,
            started_ms=started,
            ended_ms=ended,
            gap_overlap=_gap_overlaps(gaps, started, as_of_ms if ended is None else ended),
        )
        for wait_id, binding_id, slot_key, source, reason, started, ended in kept
    ]
    return WaitsResult(as_of_ms=as_of_ms, items=items, truncated=truncated, unknown_count=unknown)


_SELECT = (
    "SELECT w.wait_id, w.binding_id, w.slot_key, w.source, w.reason, w.started_ms, w.ended_ms,"
    " s.last_seen_ms FROM wait_episode w LEFT JOIN slot_seen s"
    " ON s.binding_id = w.binding_id AND s.slot_key = w.slot_key"
    " WHERE w.binding_id NOT IN (SELECT binding_id FROM untracked_bot)"
)
_ORDER = " ORDER BY w.started_ms, w.wait_id"


def open_waits(store: Store, as_of_ms: int) -> WaitsResult:
    """Open waits, earliest start first, at most `MAX_WAITS`, from one read transaction."""
    if not is_time_ms(as_of_ms):
        raise StoreUsageError("time")
    with translate_errors(), store.read() as conn:
        return _read(conn, _SELECT + " AND w.ended_ms IS NULL" + _ORDER, {}, as_of_ms)


def waits_between(store: Store, from_ms: int, to_ms: int, as_of_ms: int) -> WaitsResult:
    """Waits that overlap `[from_ms, to_ms]`, open or ended, earliest start first, at most
    `MAX_WAITS`, from one read transaction. An open wait follows the same freshness rule."""
    if not all(is_time_ms(value) for value in (from_ms, to_ms, as_of_ms)):
        raise StoreUsageError("time")
    if not from_ms < to_ms <= as_of_ms:
        raise StoreUsageError("period")
    where = " AND w.started_ms < :to AND (w.ended_ms IS NULL OR w.ended_ms > :from)"
    with translate_errors(), store.read() as conn:
        return _read(conn, _SELECT + where + _ORDER, {"from": from_ms, "to": to_ms}, as_of_ms)
