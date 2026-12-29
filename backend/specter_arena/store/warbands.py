"""Warbands (FP-69): the helper chats each Bot started, with the one state the store can prove.

Read-only, from `attempt`, `slot_seen` and the open `wait_episode` rows; nothing new is stored. A
helper is `waiting` or `working` only while it is freshly seen under the store's staleness cut.
"""

from __future__ import annotations

from dataclasses import dataclass

from .errors import StoreUsageError
from .guard import translate_errors
from .roster import feed_coverage, staleness_cut
from .store import Store
from .validate import is_time_ms

MAX_MEMBERS = 200
REST_MS = 1_800_000
WAITING = "waiting"
WORKING = "working"
UNKNOWN = "unknown"
RESTING = "resting"


@dataclass(frozen=True, slots=True)
class MemberView:
    member_id: str
    binding_id: str
    state: str
    since_ms: int | None


@dataclass(frozen=True, slots=True)
class WarbandsResult:
    as_of_ms: int
    items: list[MemberView]
    truncated: bool


# An open wait is read whatever `running` says: a question card outlives the turn that asked it
# (`owed_answer_reason`), and FP-65 draws that helper as waiting. An untracked Bot has no warband.
# After "Track again" (FP-70) a chat can have an older attempt beside its new one: only the newest
# is a member, and a run that Untrack cut is one only while its chat waits. The second half lists
# the waiting chats with no attempt at all: after "Track again" an idle row stores none
# (`resumed_worker`), but its open question is real. Their id is the hash in the wait's id.
_MEMBERS = """
SELECT a.attempt_id, a.binding_id, a.running, a.ended_ms, k.last_seen_ms, w.started_ms,
  a.started_seq
FROM attempt a
LEFT JOIN slot_seen k ON k.binding_id = a.binding_id AND k.slot_key = a.slot_key
LEFT JOIN wait_episode w ON w.binding_id = a.binding_id AND w.slot_key = a.slot_key
  AND w.ended_ms IS NULL
WHERE a.kind = 'worker'
  AND (a.end_signal IS NOT 'untracked' OR w.started_ms IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM attempt n WHERE n.binding_id = a.binding_id
                  AND n.slot_key = a.slot_key AND n.kind = 'worker'
                  AND n.started_seq > a.started_seq)
  AND a.binding_id NOT IN (SELECT binding_id FROM untracked_bot)
  AND (a.running = 1 OR a.ended_ms >= :rest_from OR w.started_ms IS NOT NULL)
UNION ALL
SELECT 'att_' || substr(w.wait_id, 5), w.binding_id, 0, NULL, k.last_seen_ms, w.started_ms,
  w.started_seq
FROM wait_episode w
LEFT JOIN slot_seen k ON k.binding_id = w.binding_id AND k.slot_key = w.slot_key
WHERE w.ended_ms IS NULL AND w.source = 'helper'
  AND w.binding_id NOT IN (SELECT binding_id FROM untracked_bot)
  AND NOT EXISTS (SELECT 1 FROM attempt a WHERE a.binding_id = w.binding_id
                  AND a.slot_key = w.slot_key AND a.kind = 'worker')
ORDER BY 2, 7, 1
"""


def _state(
    running: bool, ended: int | None, seen: int | None, wait: int | None, cut: int, rest_from: int
) -> tuple[str, int | None] | None:
    """The state and its `sinceMs`, or None when the helper has left. First match wins."""
    fresh = seen is not None and seen >= cut
    if fresh and wait is not None:
        return WAITING, wait
    if running:
        if fresh:
            return WORKING, None
        return (UNKNOWN, None) if seen is not None and seen >= rest_from else None
    return (RESTING, ended) if ended is not None and ended >= rest_from else None


def warbands(store: Store, as_of_ms: int) -> WarbandsResult:
    """Members by Bot, then by start, at most `MAX_MEMBERS`, from one read transaction.

    `attempt.ended_ms` moves whenever an idle row's facts change, so a resting member's `since_ms`
    is its last stored change, never the moment it finished."""
    if not is_time_ms(as_of_ms):
        raise StoreUsageError("time")
    rest_from = as_of_ms - REST_MS
    items: list[MemberView] = []
    truncated = False
    with translate_errors(), store.read() as conn:
        cut = staleness_cut(feed_coverage(conn, as_of_ms))
        for member_id, binding_id, running, ended, seen, wait, _ in conn.execute(
            _MEMBERS, {"rest_from": rest_from}
        ):
            found = _state(bool(running), ended, seen, wait, cut, rest_from)
            if found is None:
                continue
            if len(items) == MAX_MEMBERS:
                truncated = True
                break
            items.append(MemberView(str(member_id), str(binding_id), *found))
    return WarbandsResult(as_of_ms=as_of_ms, items=items, truncated=truncated)
