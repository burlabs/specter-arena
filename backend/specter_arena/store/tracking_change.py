"""The newest untrack or track change of one bot (FP-70), as ingest and the fold need it."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from .fold import UNTRACKED


@dataclass(frozen=True, slots=True)
class TrackingChange:
    """`after_seq` is the newest observation when the change was made: whatever has a higher `seq`
    was stored after it. It does not move when a purge deletes observations."""

    state: str
    since_ms: int
    after_seq: int

    @property
    def untracked(self) -> bool:
        return self.state == UNTRACKED


def has_table(conn: sqlite3.Connection, name: str) -> bool:
    """False on a store opened with an older migration set (tests that migrate an old store)."""
    found = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", (name,)
    ).fetchone()
    return found is not None


def newest_change(
    conn: sqlite3.Connection, binding_id: str, before_seq: int | None = None
) -> TrackingChange | None:
    """The bot's newest change, or with `before_seq` the newest one made before that observation
    was stored, so a rebuild reads each row against the change that held then. None for a bot that
    was never untracked."""
    if not has_table(conn, "bot_tracking"):
        return None
    row = conn.execute(
        "SELECT state, since_ms, after_seq FROM bot_tracking"
        " WHERE binding_id = :binding AND (:before IS NULL OR after_seq < :before)"
        " ORDER BY tracking_id DESC LIMIT 1",
        {"binding": binding_id, "before": before_seq},
    ).fetchone()
    return None if row is None else TrackingChange(str(row[0]), int(row[1]), int(row[2]))
