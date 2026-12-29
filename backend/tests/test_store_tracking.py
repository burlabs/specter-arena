"""FP-70 T1: untrack and track again (FP70-WL-01 to FP70-WL-05; FP-70-AC01 to FP-70-AC12). Rows
enter through `ingest`, as in production."""

from __future__ import annotations

import re
import sqlite3
from pathlib import Path
from typing import Any

import pytest

from backend.specter_arena.store import (
    BindingSeen,
    DmKey,
    RosterPoll,
    RosterRowIn,
    Store,
    StoreUsageError,
    UnknownBinding,
    end_run,
    open_store,
    rebuild_projection,
    roster_page,
    run_purge,
    start_run,
)
from backend.specter_arena.store.dmkey import build_dm_key
from backend.specter_arena.store.recap import recap_tasks
from backend.specter_arena.store.specters import list_assignment
from backend.specter_arena.store.tasks import task_page
from backend.specter_arena.store.tracking import (
    GONE_AFTER_MS,
    TrackingRow,
    track_bot,
    tracking_list,
    untrack_bot,
)
from backend.specter_arena.store.waits import fill_waits, open_waits, waits_between
from backend.specter_arena.store.warbands import warbands
from backend.specter_arena.store.xp import xp_summaries_v2_page

from .task_fakes import (
    MIN,
    award_total,
    beat,
    bot_turn_rows,
    covered_store,
    run_worker,
    tasks,
    worker_row,
)
from .wait_replay import own_row
from .work_fakes import RUN, T0, dm_key_of, query, run_threads, send, table_hash

KEPT = (
    "bot_binding",
    "bot_display_revision",
    "bot_presence",
    "hero_assignment",
    "avatar_revision",
    "task",
    "task_xp_entry",
    "attempt",
    "xp_entry",
)
ATTEMPTS = (
    "SELECT slot_key, running, started_ms, ended_ms, end_signal FROM attempt"
    " WHERE binding_id = ? ORDER BY started_seq, attempt_id"
)


@pytest.fixture
def rig(tmp_path: Path) -> Any:
    store, bots = covered_store(tmp_path, bots=3)
    try:
        yield store, bots
    finally:
        store.close()


def shown(store: Store, now: int) -> list[str]:
    page = roster_page(store, cursor=None, limit=50, as_of_ms=now)
    return [row.binding_id for row in page.items]


def listed_tasks(store: Store, now: int) -> set[str]:
    page = task_page(store, state=None, binding_id=None, cursor=None, limit=None, as_of_ms=now)
    return {item.binding_id for item in page.items}


def poll(at: int, *bots: int, complete: bool = True) -> RosterPoll:
    rows = tuple(RosterRowIn(f"memory-bot{b}", f"bot{b}", f"Bot {b}", None, None) for b in bots)
    return RosterPoll(True, at, rows, complete=complete)


def test_fp70_ac01_untrack_hides_the_bot_everywhere_and_track_again_brings_it_back(
    rig: Any,
) -> None:
    store, bots = rig
    run_worker(store, 0, 1, T0 + MIN, T0 + 5 * MIN)
    run_worker(store, 1, 2, T0 + 5 * MIN, T0 + 6 * MIN)
    now = T0 + 7 * MIN
    beat(store, now)
    worker_row(store, 0, 3, now, running=True, pendingApproval=True)

    def seen() -> tuple[Any, ...]:
        later = now + 5
        recap = recap_tasks(store, T0, later, later)
        return (
            shown(store, later),
            listed_tasks(store, later),
            {t.binding_id for t in recap.tasks},
            {w.binding_id for w in open_waits(store, later).items},
            list_assignment(store)[1],
        )

    both = {bots[0], bots[1]}
    assert seen() == (bots, both, both, {bots[0]}, tuple(bots))
    assert waits_between(store, T0, now + 5, now + 5).items
    assert untrack_bot(store, bots[0], now + 1) is True
    rest = {bots[1]}
    assert seen() == (bots[1:], rest, rest, set(), tuple(bots[1:]))
    assert not waits_between(store, T0, now + 5, now + 5).items
    assert track_bot(store, bots[0], now + 2) is True
    assert seen() == (bots, both, both, set(), tuple(bots)), "the wait ended at the untrack"


def test_fp70_ac02_nothing_of_an_untracked_bot_or_its_helpers_is_stored(rig: Any) -> None:
    store, bots = rig
    untrack_bot(store, bots[0], T0 + MIN)
    before = table_hash(store, "observation")
    own_row(store, 0, T0 + 2 * MIN, running=True)
    worker_row(store, 0, 1, T0 + 2 * MIN, running=True)
    bot_turn_rows(store, 0, 1, T0 + 3 * MIN, T0 + 4 * MIN, end="chat-done")
    assert table_hash(store, "observation") == before
    assert query(store, "SELECT count(*) FROM slot_seen WHERE binding_id = ?", bots[0]) == [(0,)]
    own_row(store, 1, T0 + 2 * MIN, running=True)
    assert table_hash(store, "observation") != before, "other bots are still stored"


def test_fp70_ac02_a_row_queued_before_the_change_is_refused_after_a_quick_track_again(
    rig: Any,
) -> None:
    store, bots = rig
    untrack_bot(store, bots[0], T0 + 100)
    track_bot(store, bots[0], T0 + 200)
    worker_row(store, 0, 1, T0 + 150, running=True)
    assert query(store, ATTEMPTS, bots[0]) == []
    worker_row(store, 0, 1, T0 + 200, running=True)
    assert len(query(store, ATTEMPTS, bots[0])) == 1


def test_fp70_ac03_finished_history_xp_and_hero_do_not_change(rig: Any) -> None:
    store, bots = rig
    run_worker(store, 0, 1, T0 + MIN, T0 + 5 * MIN)
    bot_turn_rows(store, 0, 1, T0 + 6 * MIN, T0 + 8 * MIN)
    before = {name: table_hash(store, name) for name in KEPT}
    xp = xp_summaries_v2_page(store, cursor=None, limit=None)
    assert award_total(store) > 0
    untrack_bot(store, bots[0], T0 + 9 * MIN)
    assert {name: table_hash(store, name) for name in KEPT} == before
    track_bot(store, bots[0], T0 + 10 * MIN)
    assert {name: table_hash(store, name) for name in KEPT} == before
    assert xp_summaries_v2_page(store, cursor=None, limit=None) == xp


def test_fp70_ac04_a_running_turn_and_helpers_end_at_the_untrack_and_earn_nothing(
    rig: Any,
) -> None:
    store, bots = rig
    bot_turn_rows(store, 0, 1, T0 + MIN, None)
    worker_row(store, 0, 1, T0 + MIN, running=True, pendingApproval=True)
    worker_row(store, 1, 2, T0 + MIN, running=True)
    cut = T0 + 20 * MIN
    beat(store, cut)
    untrack_bot(store, bots[0], cut)
    rows = query(store, ATTEMPTS, bots[0])
    assert [r[1:] for r in rows] == [(0, T0 + MIN, cut, "untracked")] * 2
    assert query(store, ATTEMPTS, bots[1])[0][1] == 1, "another bot fights on"
    mine = query(
        store,
        "SELECT state, close_reason, running, ended_ms FROM task WHERE binding_id = ?",
        bots[0],
    )
    assert mine == [("not-credited", "unknown-terminal", 0, cut)] * 2
    assert award_total(store) == 0
    assert query(store, "SELECT ended_ms FROM wait_episode") == [(cut,)]


def test_fp70_ac05_an_unchanged_helper_row_starts_a_new_fight_after_track_again(rig: Any) -> None:
    store, bots = rig
    worker_row(store, 0, 1, T0 + MIN, running=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    back = T0 + 60 * MIN
    track_bot(store, bots[0], back)
    beat(store, back + 1)
    worker_row(store, 0, 1, back + 1, running=True)
    assert [r[1:] for r in query(store, ATTEMPTS, bots[0])] == [
        (0, T0 + MIN, T0 + 2 * MIN, "untracked"),
        (1, back + 1, None, None),
    ]


def test_fp70_ac06_only_watched_time_earns_xp(rig: Any) -> None:
    store, bots = rig
    worker_row(store, 0, 1, T0 + MIN, running=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    back = T0 + 300 * MIN
    beat(store, back)
    track_bot(store, bots[0], back)
    worker_row(store, 0, 1, back, running=True)
    beat(store, back + 4 * MIN)
    worker_row(store, 0, 1, back + 4 * MIN, running=False)
    assert award_total(store) == 12, "10, plus 1 for each full 2 of the 4 watched minutes"


def test_fp70_ac06_a_helper_that_ended_unwatched_stays_cut_and_earns_nothing(rig: Any) -> None:
    store, bots = rig
    worker_row(store, 0, 1, T0 + MIN, running=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    track_bot(store, bots[0], T0 + 90 * MIN)
    before = tasks(store)
    beat(store, T0 + 91 * MIN)
    worker_row(store, 0, 1, T0 + 91 * MIN, running=False)
    assert tasks(store) == before and award_total(store) == 0
    assert [r[1:] for r in query(store, ATTEMPTS, bots[0])] == [
        (0, T0 + MIN, T0 + 2 * MIN, "untracked")
    ]


def test_fp70_ac06_a_helper_that_finished_before_the_untrack_keeps_its_end_and_its_xp(
    rig: Any,
) -> None:
    """Its unchanged idle row comes again after "Track again" and must not move the end."""
    store, bots = rig
    run_worker(store, 0, 1, T0 + MIN, T0 + 11 * MIN)
    untrack_bot(store, bots[0], T0 + 12 * MIN)
    track_bot(store, bots[0], T0 + 2000 * MIN)
    before = (tasks(store), query(store, ATTEMPTS, bots[0]))
    beat(store, T0 + 2001 * MIN)
    worker_row(store, 0, 1, T0 + 2001 * MIN, running=False)
    assert (tasks(store), query(store, ATTEMPTS, bots[0])) == before
    # It runs again: a new fight from now, not a longer old one.
    worker_row(store, 0, 1, T0 + 2002 * MIN, running=True)
    assert [r[2:4] for r in query(store, ATTEMPTS, bots[0])] == [
        (T0 + MIN, T0 + 11 * MIN),
        (T0 + 2002 * MIN, None),
    ]


def test_fp70_ac06_a_wait_at_the_end_never_turns_into_xp_after_track_again(rig: Any) -> None:
    store, bots = rig
    # A question on a row that still runs, then idle with the question owed: not credited.
    run_worker(store, 0, 1, T0 + MIN, T0 + 11 * MIN, pendingApproval=True)
    earned = award_total(store)
    untrack_bot(store, bots[0], T0 + 12 * MIN)
    track_bot(store, bots[0], T0 + 900 * MIN)
    beat(store, T0 + 901 * MIN)
    worker_row(store, 0, 1, T0 + 901 * MIN, running=False)
    assert award_total(store) == earned


def test_fp70_ac06_helpers_that_came_and_went_unwatched_earn_nothing(rig: Any) -> None:
    store, bots = rig
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    back = T0 + 90 * MIN
    track_bot(store, bots[0], back)
    beat(store, back + MIN)
    worker_row(store, 0, 7, back + MIN, running=False)
    assert query(store, ATTEMPTS, bots[0]) == [] and tasks(store) == []
    # One made after the change counts as always.
    worker_row(store, 0, 8, back + MIN, running=True, createdMs=back + 1)
    assert len(tasks(store)) == 1


def test_fp70_ac07_a_second_change_writes_nothing_even_from_two_threads(rig: Any) -> None:
    store, bots = rig
    assert track_bot(store, bots[0], T0) is False
    both = run_threads(*[lambda: untrack_bot(store, bots[0], T0 + 5)] * 2)
    assert sorted(both) == [False, True]
    before = (table_hash(store, "observation"), table_hash(store, "bot_tracking"))
    assert untrack_bot(store, bots[0], T0 + 9) is False
    assert (table_hash(store, "observation"), table_hash(store, "bot_tracking")) == before


def test_fp70_ac07_the_table_itself_refuses_a_repeat_a_change_and_a_delete(rig: Any) -> None:
    store, bots = rig
    insert = "INSERT INTO bot_tracking (binding_id, state, since_ms, after_seq) VALUES (?, ?, 1, 1)"
    untrack_bot(store, bots[0], T0)
    for sql, params in (
        (insert, (bots[0], "untracked")),
        (insert, (bots[1], "tracked")),
        ("UPDATE bot_tracking SET since_ms = 2", ()),
        ("DELETE FROM bot_tracking", ()),
    ):
        with pytest.raises(sqlite3.IntegrityError), store.write() as conn:
            conn.execute(sql, params)


def test_a_clock_that_steps_back_never_dates_a_change_before_the_last_one(rig: Any) -> None:
    store, bots = rig
    untrack_bot(store, bots[0], T0 + 500)
    track_bot(store, bots[0], T0)
    assert query(store, "SELECT since_ms FROM bot_tracking") == [(T0 + 500,), (T0 + 500,)]


def test_unknown_ids_and_bad_arguments_write_nothing(rig: Any) -> None:
    store, bots = rig
    for change in (untrack_bot, track_bot):
        with pytest.raises(UnknownBinding):
            change(store, "bnd_" + "9" * 24, T0)
        with pytest.raises(StoreUsageError):
            change(store, 7, T0)  # type: ignore[arg-type]
        with pytest.raises(StoreUsageError):
            change(store, bots[0], -1)
    assert query(store, "SELECT count(*) FROM bot_tracking") == [(0,)]


def test_fp70_ac08_the_state_survives_a_restart(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    worker_row(store, 0, 1, T0 + MIN, running=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    end_run(store, run_id=RUN, now_ms=T0 + 3 * MIN, reason="restart")
    store.close()
    store = open_store(tmp_path / "data")
    try:
        start_run(store, run_id="run-00000002", now_ms=T0 + 4 * MIN)
        assert shown(store, T0 + 4 * MIN) == [bots[1]]
        worker_row(store, 0, 1, T0 + 5 * MIN, running=True, needsInput=True)
        assert [r[1] for r in query(store, ATTEMPTS, bots[0])] == [0]
    finally:
        store.close()


def test_fp70_ac08_a_rebuild_and_a_refill_give_the_same_attempts_and_waits(rig: Any) -> None:
    store, bots = rig
    bot_turn_rows(store, 0, 1, T0 + MIN, None)
    own_row(store, 0, T0 + MIN + 1, running=True, needsInput=True)
    worker_row(store, 0, 1, T0 + MIN, running=True, pendingApproval=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    track_bot(store, bots[0], T0 + 3 * MIN)
    worker_row(store, 0, 1, T0 + 4 * MIN, running=True, pendingApproval=True)
    tables = ("attempt", "wait_episode", "bot_state")
    before = [table_hash(store, name) for name in tables]
    rebuild_projection(store, as_of_ms=T0 + 5 * MIN)
    assert [table_hash(store, name) for name in tables] == before
    with store.write() as conn:
        fill_waits(conn)
    assert [table_hash(store, name) for name in tables] == before


def test_fp70_ac08_a_purge_keeps_the_marker_so_a_rebuild_reopens_nothing(rig: Any) -> None:
    store, bots = rig
    own_row(store, 0, T0 + MIN, running=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    track_bot(store, bots[0], T0 + 3 * MIN)
    run_purge(store, T0 + 10 * MIN, lambda: T0 + 20 * MIN)
    rebuild_projection(store, as_of_ms=T0 + 20 * MIN)
    marker = "SELECT count(*) FROM observation WHERE event_type = 'untracked'"
    assert query(store, marker) == [(1,)]
    assert [r for r in query(store, ATTEMPTS, bots[0]) if r[1]] == []


def test_fp70_ac08_after_a_purge_and_a_rebuild_a_resumed_helper_still_earns(rig: Any) -> None:
    """The purge takes the cut attempt. The resumed one must keep its own id, or the task sweep of
    every bot would fail from then on."""
    store, bots = rig
    worker_row(store, 0, 1, T0 + MIN, running=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    back = T0 + 100 * MIN
    beat(store, back)
    track_bot(store, bots[0], back)
    worker_row(store, 0, 1, back, running=True)
    before = query(store, ATTEMPTS, bots[0])[1:]
    run_purge(store, T0 + 50 * MIN, lambda: back + 1)
    rebuild_projection(store, as_of_ms=back + 1)
    assert query(store, ATTEMPTS, bots[0]) == before
    beat(store, back + 4 * MIN)
    worker_row(store, 0, 1, back + 4 * MIN, running=False)
    assert award_total(store) == 12
    run_worker(store, 1, 2, back + 5 * MIN, back + 6 * MIN)
    assert award_total(store) == 22, "other bots go on earning"


def test_fp70_ac10_an_untrusted_list_that_names_the_bot_clears_the_mark_too(rig: Any) -> None:
    store, bots = rig
    send(store, poll(T0, 1, 2), poll(T0 + GONE_AFTER_MS, 1, 2))
    assert [row.binding_id for row in tracking_list(store)] == [bots[0]]
    send(store, poll(T0 + GONE_AFTER_MS + MIN, 0, complete=False))
    assert tracking_list(store) == ()


def test_a_clock_that_steps_back_does_not_lose_the_poll(rig: Any) -> None:
    store, bots = rig
    send(store, poll(T0 + MIN, 1, 2))
    send(store, poll(T0, 1, 2))
    assert query(store, "SELECT first_ms, last_ms FROM bot_missing") == [(T0 + MIN, T0 + MIN)]


def test_fp70_ac10_gone_needs_two_trusted_lists_ten_minutes_apart(rig: Any) -> None:
    store, bots = rig
    send(store, poll(T0, 0, 1, 2))
    send(store, poll(T0 + MIN, 1, 2))
    assert tracking_list(store) == ()
    send(store, poll(T0 + MIN + GONE_AFTER_MS - 1, 1, 2))
    assert tracking_list(store) == ()
    send(store, poll(T0 + MIN + GONE_AFTER_MS, 1, 2))
    assert tracking_list(store) == (TrackingRow(bots[0], "Bot 0", True, T0 + MIN, True),)
    assert shown(store, T0 + 20 * MIN) == bots, "FP-70-AC11: gone is a mark, never an untrack"
    send(store, poll(T0 + 30 * MIN, 0, 1, 2))
    assert tracking_list(store) == ()


def test_fp70_ac09_untrusted_lists_prove_nothing(rig: Any) -> None:
    store, bots = rig
    send(store, poll(T0, 0, 1, 2))
    for minute in range(1, 40):
        send(store, poll(T0 + minute * MIN, complete=False))
        send(store, RosterPoll(False, T0 + minute * MIN + 1, (), "roster-unavailable"))
    assert tracking_list(store) == ()
    assert shown(store, T0 + 40 * MIN) == bots


def test_an_untracked_bot_can_be_gone_too_and_keeps_its_untrack_time(rig: Any) -> None:
    store, bots = rig
    untrack_bot(store, bots[2], T0 + 5)
    assert tracking_list(store) == (TrackingRow(bots[2], None, False, T0 + 5, False),)
    send(store, poll(T0 + MIN, 0, 1), poll(T0 + MIN + GONE_AFTER_MS, 0, 1))
    assert tracking_list(store) == (TrackingRow(bots[2], None, False, T0 + 5, True),)


def test_fp70_ac12_the_same_name_is_a_new_bot_and_the_same_key_stays_untracked(rig: Any) -> None:
    store, bots = rig
    run_worker(store, 0, 1, T0 + MIN, T0 + 5 * MIN)
    earned = award_total(store)
    untrack_bot(store, bots[0], T0 + 6 * MIN)
    # Made again with the same name: Crew gives it a new memory store.
    again = DmKey(dm_key_of(0).member_id, "memory-bot0-made-again")
    send(store, BindingSeen(again, T0 + 7 * MIN))
    # Started from the kept memory: the same key, so the same bot.
    send(store, BindingSeen(dm_key_of(0), T0 + 7 * MIN))
    now = shown(store, T0 + 8 * MIN)
    assert bots[0] not in now and len(now) == 3
    page = xp_summaries_v2_page(store, cursor=None, limit=None)
    assert {s.binding_id: s.total_xp for s in page.items} == {bots[0]: earned}


def test_a_stored_marker_carries_no_text(rig: Any) -> None:
    store, bots = rig
    untrack_bot(store, bots[0], T0 + 5)
    assert query(
        store,
        "SELECT kind, source, slot_key, payload, received_at_ms FROM observation"
        " WHERE event_type = 'untracked'",
    ) == [("event", "owner", build_dm_key(dm_key_of(0)), "{}", T0 + 5)]


def test_a_warband_leaves_with_its_bot_and_comes_back_once(rig: Any) -> None:
    """FP-69 with FP-70: no helper of an untracked bot is listed, and after Track again a helper
    that is still running is one member, not also the run that Untrack cut."""
    store, bots = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True, pendingApproval=True)
    worker_row(store, 1, 2, T0 + MIN, running=True)

    def members(now: int) -> list[tuple[str, str]]:
        return [(item.binding_id, item.state) for item in warbands(store, now).items]

    assert sorted(members(T0 + MIN)) == sorted([(bots[0], "waiting"), (bots[1], "working")])
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    beat(store, T0 + 2 * MIN)
    assert members(T0 + 2 * MIN) == [(bots[1], "working")]
    back = T0 + 3 * MIN
    track_bot(store, bots[0], back)
    assert [bot for bot, _ in members(back)] == [bots[1]]
    beat(store, back + 1)
    worker_row(store, 0, 1, back + 1, running=True, pendingApproval=True)
    assert [state for bot, state in members(back + 1) if bot == bots[0]] == ["waiting"]


def _states(store: Store, binding_id: str, now: int) -> list[str]:
    return [item.state for item in warbands(store, now).items if item.binding_id == binding_id]


def test_fp70_ac18_a_helper_that_rested_at_untrack_is_one_member_after_track_again(
    rig: Any,
) -> None:
    store, bots = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True)
    worker_row(store, 0, 1, T0 + 2 * MIN, running=False)
    assert _states(store, bots[0], T0 + 2 * MIN) == ["resting"]
    untrack_bot(store, bots[0], T0 + 3 * MIN)
    track_bot(store, bots[0], T0 + 4 * MIN)
    beat(store, T0 + 5 * MIN)
    worker_row(store, 0, 1, T0 + 5 * MIN, running=True)
    assert _states(store, bots[0], T0 + 5 * MIN) == ["working"]
    later = T0 + 185 * MIN
    beat(store, later)
    worker_row(store, 0, 1, later, running=True, pendingApproval=True)
    assert len(open_waits(store, later).items) == 1
    assert _states(store, bots[0], later) == ["waiting"]


def test_fp70_ac18_a_waiting_helper_that_is_not_running_is_listed_after_track_again(
    rig: Any,
) -> None:
    store, bots = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    track_bot(store, bots[0], T0 + 3 * MIN)
    now = T0 + 4 * MIN
    beat(store, now)
    worker_row(store, 0, 1, now, running=False, needsInput=True)
    assert len(open_waits(store, now).items) == 1
    assert _states(store, bots[0], now) == ["waiting"]


def test_fp70_ac18_a_helper_that_never_ran_before_untrack_earns_nothing_for_it(rig: Any) -> None:
    store, bots = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=False)
    assert tasks(store) == []
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    track_bot(store, bots[0], T0 + 3 * MIN)
    beat(store, T0 + 4 * MIN)
    worker_row(store, 0, 1, T0 + 4 * MIN, running=True)
    assert len(tasks(store)) == 1, "only the run after Track again is a task"
    assert award_total(store) == 0


def test_fp70_ac18_a_helper_first_seen_idle_with_a_question_is_listed_after_track_again(
    rig: Any,
) -> None:
    """The chat started while the bot was untracked, so no attempt is stored for it. The second
    bot was never untracked."""
    store, bots = rig
    beat(store, T0 + MIN)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    track_bot(store, bots[0], T0 + 5 * MIN)
    now = T0 + 6 * MIN
    beat(store, now)
    worker_row(store, 0, 1, now, running=False, needsInput=True, createdMs=T0 + 3 * MIN)
    worker_row(store, 1, 2, now, running=False, needsInput=True)
    assert query(store, ATTEMPTS, bots[0]) == []
    assert len(open_waits(store, now).items) == 2
    assert _states(store, bots[0], now) == _states(store, bots[1], now) == ["waiting"]
    ids = [item.member_id for item in warbands(store, now).items]
    assert all(re.fullmatch("att_[0-9a-f]{24}", member_id) for member_id in ids)
    rebuild_projection(store, as_of_ms=now)
    assert [item.member_id for item in warbands(store, now).items] == ids
    assert tasks(store) == []
    # A real run of 4 minutes is one member and earns once, for the run alone.
    beat(store, now + MIN)
    worker_row(store, 0, 1, now + MIN, running=True, createdMs=T0 + 3 * MIN)
    assert _states(store, bots[0], now + MIN) == ["working"]
    beat(store, now + 5 * MIN)
    worker_row(store, 0, 1, now + 5 * MIN, running=False, createdMs=T0 + 3 * MIN)
    assert _states(store, bots[0], now + 5 * MIN) == ["resting"]
    assert award_total(store) == 12


def test_fp70_ac18_a_waiting_helper_leaves_with_its_bot_when_it_has_no_attempt(rig: Any) -> None:
    store, bots = rig
    untrack_bot(store, bots[0], T0 + MIN)
    track_bot(store, bots[0], T0 + 2 * MIN)
    now = T0 + 3 * MIN
    beat(store, now)
    worker_row(store, 0, 1, now, running=False, needsInput=True)
    assert _states(store, bots[0], now) == ["waiting"]
    untrack_bot(store, bots[0], now + 1)
    assert _states(store, bots[0], now + 1) == []


def test_fp70_ac18_a_waiting_helper_stays_listed_after_a_purge_and_a_rebuild(rig: Any) -> None:
    store, bots = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True)
    untrack_bot(store, bots[0], T0 + 2 * MIN)
    track_bot(store, bots[0], T0 + 3 * MIN)
    now = T0 + 30 * MIN
    beat(store, now)
    worker_row(store, 0, 1, now, running=False, needsInput=True)
    assert _states(store, bots[0], now) == ["waiting"]
    run_purge(store, T0 + 10 * MIN, lambda: now)
    rebuild_projection(store, as_of_ms=now)
    assert query(store, ATTEMPTS, bots[0]) == []
    assert len(open_waits(store, now).items) == 1
    assert _states(store, bots[0], now) == ["waiting"]
    assert award_total(store) == 0


def test_fp70_ac18_five_waiting_helpers_are_five_members_after_two_untracks(rig: Any) -> None:
    """One ran before the first untrack, two were idle, and two are first seen after it."""
    store, bots = rig
    beat(store, T0 + MIN)
    for number in range(1, 4):
        worker_row(store, 0, number, T0 + MIN, running=number == 1)
    for start in (T0 + 2 * MIN, T0 + 5 * MIN):
        untrack_bot(store, bots[0], start)
        track_bot(store, bots[0], start + MIN)
        now = start + 2 * MIN
        beat(store, now)
        for number in range(1, 6):
            worker_row(store, 0, number, now, running=False, needsInput=True)
        assert _states(store, bots[0], now) == ["waiting"] * 5
        assert len({item.member_id for item in warbands(store, now).items}) == 5
    assert award_total(store) == 0


def test_the_list_reads_one_row_past_the_cap(rig: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    store, bots = rig
    for bot in bots:
        untrack_bot(store, bot, T0)
    monkeypatch.setattr("backend.specter_arena.store.tracking.MAX_TRACKING", 2)
    assert [row.binding_id for row in tracking_list(store)] == bots
    monkeypatch.setattr("backend.specter_arena.store.tracking.MAX_TRACKING", 1)
    assert len(tracking_list(store)) == 2
