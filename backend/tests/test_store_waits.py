"""FP-65 T2: `wait_episode` from stored slot rows (FP65-WL-02 to FP65-WL-04; FP-65-AC01 to
FP-65-AC05). Rows enter through `ingest`, as in production."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from backend.specter_arena.store import CoverageMark, Store, open_store, rebuild_projection
from backend.specter_arena.store import waits as waits_mod
from backend.specter_arena.store.waits import (
    MAX_WAITS,
    fill_waits,
    open_waits,
    wait_id_for,
    waits_between,
)

from .task_fakes import MIN, beat, covered_store, worker_row, worker_slot
from .wait_replay import HELPER_WAITS, OWN_WAITS, own_row, replay
from .work_fakes import T0, query, send

ALL_WAITS = "SELECT * FROM wait_episode ORDER BY wait_id"


@pytest.fixture
def rig(tmp_path: Path) -> Any:
    store, bots = covered_store(tmp_path, bots=3)
    try:
        yield store, bots
    finally:
        store.close()


def episodes(store: Store) -> list[tuple[Any, ...]]:
    return query(
        store,
        "SELECT binding_id, slot_key, source, reason, started_ms, ended_ms FROM wait_episode"
        " ORDER BY started_seq",
    )


def test_fp65_ac01_a_running_helper_with_a_pending_approval_opens_one_wait_for_its_bot(
    rig: Any,
) -> None:
    store, bots = rig
    beat(store, T0 + MIN)
    worker_row(store, 1, 7, T0 + MIN, running=True, pendingApproval=True)
    assert episodes(store) == [
        (bots[1], worker_slot(7), "helper", "approval-pending", T0 + MIN, None)
    ]
    result = open_waits(store, T0 + MIN)
    assert [(w.binding_id, w.source, w.slot_key) for w in result.items] == [
        (bots[1], "helper", worker_slot(7))
    ]


def test_fp65_ac02_waiting_for_input_and_has_options_never_open_a_wait(rig: Any) -> None:
    store, _ = rig
    beat(store, T0 + MIN)
    own_row(store, 0, T0 + MIN, running=True, waitingForInput=True, hasOptions=True)
    worker_row(store, 0, 1, T0 + MIN, running=True, waitingForInput=True, hasOptions=True)
    # A pending approval on a row that is not running is a stale reading, not a wait.
    worker_row(store, 0, 2, T0 + MIN, running=False, pendingApproval=True)
    assert episodes(store) == []


def test_fp65_ac02_a_wait_opens_and_closes_only_by_owed_answer_reason(rig: Any) -> None:
    store, bots = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True, needsInput=True)
    worker_row(store, 0, 1, T0 + MIN + 1, running=True, needsInput=True, waitingForInput=True)
    worker_row(store, 0, 1, T0 + MIN + 2, running=True, hasOptions=True)
    assert episodes(store) == [
        (bots[0], worker_slot(1), "helper", "question-pending", T0 + MIN, T0 + MIN + 2)
    ]


def test_a_reason_change_ends_the_wait_and_opens_the_next(rig: Any) -> None:
    store, bots = rig
    beat(store, T0 + MIN)
    own_row(store, 2, T0 + MIN, running=True, pendingApproval=True)
    own_row(store, 2, T0 + MIN + 5, running=True, needsInput=True)
    got = episodes(store)
    assert [(g[2], g[3], g[4], g[5]) for g in got] == [
        ("bot", "approval-pending", T0 + MIN, T0 + MIN + 5),
        ("bot", "question-pending", T0 + MIN + 5, None),
    ]
    assert {g[0] for g in got} == {bots[2]}


def test_the_same_reason_again_keeps_one_open_wait(rig: Any) -> None:
    store, _ = rig
    beat(store, T0 + MIN)
    for n in range(4):
        own_row(store, 0, T0 + MIN + n, running=True, pendingApproval=True)
    assert [g[4:] for g in episodes(store)] == [(T0 + MIN, None)]


def test_a_stale_own_chat_row_neither_opens_nor_closes_a_wait(rig: Any) -> None:
    store, _ = rig
    beat(store, T0 + MIN)
    own_row(store, 0, T0 + MIN, running=True, turn=5, turnGen="cd01", pendingApproval=True)
    # Turn 4 of the same generation is older than what the projection holds.
    own_row(store, 0, T0 + MIN + 1, running=False, turn=4, turnGen="cd01")
    own_row(store, 1, T0 + MIN, running=True, turn=5, turnGen="cd01", lastActivityMs=9)
    own_row(store, 1, T0 + MIN + 1, running=True, turn=4, turnGen="cd01", pendingApproval=True)
    got = episodes(store)
    assert [(g[3], g[5]) for g in got] == [("approval-pending", None)]
    fill_check = query(store, "SELECT count(*) FROM wait_fill")
    assert fill_check == [(0,)]


def test_fp65_ac03_the_replay_fixture_yields_exactly_fifty_waits(rig: Any) -> None:
    store, _ = rig
    replay(store)
    got = episodes(store)
    assert len(got) == OWN_WAITS + HELPER_WAITS == 50
    assert sum(1 for g in got if g[2] == "bot") == 15
    assert sum(1 for g in got if g[2] == "helper") == 35
    assert all(g[3] == "approval-pending" and g[5] is not None for g in got)


def test_fp65_ac04_a_rebuild_gives_the_same_ids_starts_and_ends(rig: Any) -> None:
    store, _ = rig
    end = replay(store)
    beat(store, end)
    worker_row(store, 0, 99, end, running=True, needsInput=True)
    before = query(store, ALL_WAITS)
    rebuild_projection(store, as_of_ms=end)
    assert query(store, ALL_WAITS) == before
    with store.write() as conn:
        fill_waits(conn)
    assert query(store, ALL_WAITS) == before
    started = query(store, "SELECT wait_id, slot_key, reason, started_seq FROM wait_episode")
    assert all(row[0] == wait_id_for(row[1], row[2], row[3]) for row in started)


def test_a_wait_id_is_wai_and_24_hex_and_depends_on_its_parts() -> None:
    one = wait_id_for("chat-1-2", "approval-pending", 3)
    assert one.startswith("wai_") and len(one) == 28
    int(one[4:], 16)
    assert one == wait_id_for("chat-1-2", "approval-pending", 3)
    assert one != wait_id_for("chat-1-2", "question-pending", 3)
    assert one != wait_id_for("chat-1-2", "approval-pending", 4)


def test_fp65_ac05_an_uncovered_feed_counts_every_open_wait_as_unknown(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path, covered=False)
    try:
        beat(store, T0 + MIN)
        worker_row(store, 0, 1, T0 + MIN, running=True, pendingApproval=True)
        result = open_waits(store, T0 + MIN)
        assert result.items == [] and result.unknown_count == 1
    finally:
        store.close()


def test_fp65_ac05_a_stale_heartbeat_counts_the_open_wait_as_unknown(rig: Any) -> None:
    store, _ = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True, pendingApproval=True)
    assert len(open_waits(store, T0 + MIN).items) == 1
    result = open_waits(store, T0 + 10 * MIN)
    assert result.items == [] and result.unknown_count == 1


def test_fp65_ac05_a_chat_not_seen_since_coverage_reopened_is_unknown(rig: Any) -> None:
    store, _ = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True, pendingApproval=True)
    worker_row(store, 0, 2, T0 + MIN, running=True, needsInput=True)
    beat(store, T0 + 2 * MIN)
    send(store, CoverageMark("close", T0 + 2 * MIN, "restart"))
    send(store, CoverageMark("open-covered", T0 + 3 * MIN))
    beat(store, T0 + 4 * MIN)
    worker_row(store, 0, 2, T0 + 4 * MIN, running=True, needsInput=True)
    result = open_waits(store, T0 + 4 * MIN)
    assert [w.slot_key for w in result.items] == [worker_slot(2)]
    assert result.unknown_count == 1
    assert result.items[0].gap_overlap is True
    # The stored wait stays; only the read leaves it out.
    assert len(query(store, "SELECT 1 FROM wait_episode WHERE ended_ms IS NULL")) == 2


def test_open_waits_are_earliest_first_and_capped(rig: Any) -> None:
    store, _ = rig
    ms = T0 + MIN
    beat(store, ms)
    for n in range(MAX_WAITS + 3):
        worker_row(store, n % 3, n + 1, ms + n, running=True, pendingApproval=True)
    beat(store, ms + MAX_WAITS + 3)
    result = open_waits(store, ms + MAX_WAITS + 3)
    assert len(result.items) == MAX_WAITS and result.truncated
    starts = [w.started_ms for w in result.items]
    assert starts == sorted(starts) and starts[0] == ms
    assert result.unknown_count == 0
    assert not any(w.gap_overlap for w in result.items)


def test_waits_between_lists_ended_and_open_waits_that_overlap_the_period(rig: Any) -> None:
    store, _ = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True, pendingApproval=True)
    worker_row(store, 0, 1, T0 + 2 * MIN, running=False)
    beat(store, T0 + 5 * MIN)
    worker_row(store, 0, 2, T0 + 5 * MIN, running=True, needsInput=True)
    beat(store, T0 + 6 * MIN)
    got = waits_between(store, T0, T0 + 6 * MIN, T0 + 6 * MIN)
    assert [(w.slot_key, w.ended_ms) for w in got.items] == [
        (worker_slot(1), T0 + 2 * MIN),
        (worker_slot(2), None),
    ]
    later = waits_between(store, T0 + 3 * MIN, T0 + 6 * MIN, T0 + 6 * MIN)
    assert [w.slot_key for w in later.items] == [worker_slot(2)]
    assert open_waits(store, T0 + 6 * MIN).items == later.items


@pytest.mark.parametrize(
    "args", [(-1, 2, 3), (2, 2, 3), (1, 5, 3), (1, 2, True)], ids=["neg", "empty", "future", "bool"]
)
def test_waits_between_refuses_a_bad_period(rig: Any, args: tuple[Any, ...]) -> None:
    from backend.specter_arena.store import StoreUsageError

    store, _ = rig
    with pytest.raises(StoreUsageError):
        waits_between(store, *args)


def test_open_waits_refuses_a_bad_time(rig: Any) -> None:
    from backend.specter_arena.store import StoreUsageError

    with pytest.raises(StoreUsageError):
        open_waits(rig[0], -1)


def _v13_store_with_waits(data: Path) -> None:
    from backend.specter_arena.store.migrate import load_migrations

    old = open_store(data, migrations=load_migrations()[:13])
    from backend.specter_arena.store import BindingSeen, start_run

    from .work_fakes import RUN, dm_key_of

    start_run(old, run_id=RUN, now_ms=T0 - 1)
    send(old, BindingSeen(dm_key_of(0), T0), CoverageMark("open-covered", T0 - 1))
    beat(old, T0 + MIN)
    worker_row(old, 0, 1, T0 + MIN, running=True, pendingApproval=True)
    worker_row(old, 0, 1, T0 + 2 * MIN, running=False)
    own_row(old, 0, T0 + 3 * MIN, running=True, needsInput=True)
    assert query(old, "SELECT name FROM sqlite_master WHERE name = 'wait_episode'") == []
    old.close()


def test_the_first_open_after_upgrade_fills_waits_once(tmp_path: Path) -> None:
    data = tmp_path / "data"
    _v13_store_with_waits(data)
    store = open_store(data)
    try:
        got = episodes(store)
        assert [(g[2], g[3], g[5]) for g in got] == [
            ("helper", "approval-pending", T0 + 2 * MIN),
            ("bot", "question-pending", None),
        ]
        assert query(store, "SELECT count(*) FROM wait_fill") == [(0,)]
    finally:
        store.close()
    again = open_store(data)
    try:
        assert len(episodes(again)) == 2
    finally:
        again.close()


def test_a_crash_before_the_fill_commits_leaves_it_owed_and_the_next_open_repeats_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data = tmp_path / "data"
    _v13_store_with_waits(data)

    def crash(conn: Any) -> int:
        conn.execute("INSERT INTO wait_episode SELECT * FROM wait_episode WHERE 0")
        raise RuntimeError("crash")

    monkeypatch.setattr(waits_mod, "fill_waits", crash)
    with pytest.raises(RuntimeError):
        open_store(data)
    monkeypatch.undo()
    store = open_store(data)
    try:
        assert len(episodes(store)) == 2
        assert query(store, "SELECT count(*) FROM wait_fill") == [(0,)]
    finally:
        store.close()


def test_a_new_store_owes_no_fill(rig: Any) -> None:
    assert query(rig[0], "SELECT count(*) FROM wait_fill") == [(0,)]


def test_fp65_ac12_no_xp_achievement_or_level_code_reads_waits() -> None:
    """FP65-REQ-02: waits are display facts. Only the wait fold, its reads, the projection that
    calls the fold, the purge and the store open name the table."""
    root = Path(__file__).resolve().parents[1] / "specter_arena"
    readers = {
        str(path.relative_to(root))
        for path in root.rglob("*.py")
        if "wait_episode" in path.read_text(encoding="utf-8")
        or "store.waits" in path.read_text(encoding="utf-8")
        or "from .waits" in path.read_text(encoding="utf-8")
        or "db_waits" in path.read_text(encoding="utf-8")
    }
    assert readers <= {
        "store/waits.py",
        "store/warbands.py",
        "store/projection.py",
        "store/lifecycle.py",
        "store/store.py",
        "work/service.py",
        "work/waits_wire.py",
    }


def test_fp65_ac12_a_wait_and_its_end_change_no_xp_row(rig: Any) -> None:
    store, _ = rig
    tables = ("xp_entry", "task_xp_entry")
    before = {t: query(store, f"SELECT * FROM {t}") for t in tables}
    beat(store, T0 + MIN)
    own_row(store, 0, T0 + MIN, running=True, pendingApproval=True)
    own_row(store, 0, T0 + MIN + 1, running=True)
    assert len(episodes(store)) == 1
    assert {t: query(store, f"SELECT * FROM {t}") for t in tables} == before
