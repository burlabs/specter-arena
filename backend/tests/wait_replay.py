"""Replay fixture for the FP-65 wait tests: the counted shape of one owner's store (FP-65
requirements, Evidence), 15 approval waits in Bots' own chats and 35 in helper chats, at most two
open at once, every helper started by a Bot. Rows enter through `ingest` as the collector sends
them, with noise flags (`waitingForInput`, `hasOptions`) that must never open a wait. Test-time
only."""

from __future__ import annotations

from typing import Any

from backend.specter_arena.store import Store
from backend.specter_arena.store.dmkey import build_dm_key

from .task_fakes import MIN, beat, worker_row
from .work_fakes import T0, dm_key_of, observe, send

OWN_WAITS = 15
HELPER_WAITS = 35
BOTS = 3


def own_row(store: Store, bot: int, ms: int, **facts: Any) -> None:
    key = build_dm_key(dm_key_of(bot))
    send(store, observe(store, key, ms, **facts))


def replay(store: Store, start_ms: int = T0) -> int:
    """Write the 50 waits, each opened and closed; returns the time after the last row."""
    ms = start_ms
    helper = 0
    for n in range(OWN_WAITS + HELPER_WAITS):
        bot = n % BOTS
        ms += MIN
        beat(store, ms)
        if n < OWN_WAITS:
            own_row(store, bot, ms, running=True, waitingForInput=True)
            own_row(store, bot, ms + 1, running=True, pendingApproval=True)
            own_row(store, bot, ms + 2, running=True, pendingApproval=True, hasOptions=True)
            own_row(store, bot, ms + 3, running=False, waitingForInput=True, hasOptions=True)
        else:
            helper += 1
            worker_row(store, bot, helper, ms, running=True, waitingForInput=True)
            worker_row(store, bot, helper, ms + 1, running=True, pendingApproval=True)
            # Ten minutes, as Crew's default approval timeout ends most helper waits.
            later = ms + (10 * MIN if helper % 2 else MIN)
            beat(store, later)
            worker_row(store, bot, helper, later, running=False, hasOptions=True)
            ms = later
    return ms + MIN
