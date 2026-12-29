"""FP-69 T3: the warband read (FP69-WL-02; FP-69-AC04 to FP-69-AC07). Every state row, both
30-minute edges, a coverage gap, a helper that never ran, the cap and a rebuild."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from backend.specter_arena.store import CoverageMark, rebuild_projection
from backend.specter_arena.store.errors import StoreUsageError
from backend.specter_arena.store.waits import open_waits
from backend.specter_arena.store.warbands import MAX_MEMBERS, REST_MS, warbands

from .task_fakes import MIN, T0, beat, bot_turn_rows, covered_store, run_worker, worker_row
from .work_fakes import query, send

START = T0 + 10


def states(store: Any, as_of: int) -> list[tuple[str, int | None]]:
    return [(item.state, item.since_ms) for item in warbands(store, as_of).items]


def test_a_bot_with_no_helper_has_no_member(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START + MIN)
    result = warbands(store, START + MIN)
    assert (result.items, result.truncated, result.as_of_ms) == ([], False, START + MIN)


def test_each_state_and_its_since(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True)
    worker_row(store, 0, 2, START + 1, running=True, pendingApproval=True)
    worker_row(store, 0, 3, START + 2, running=False)
    worker_row(store, 1, 4, START + 3, running=True)
    beat(store, START + MIN)
    found = warbands(store, START + MIN).items
    by_bot = {b: [(i.state, i.since_ms) for i in found if i.binding_id == b] for b in bots}
    assert by_bot[bots[0]] == [("working", None), ("waiting", START + 1), ("resting", START + 2)]
    assert by_bot[bots[1]] == [("working", None)]
    assert {i.member_id for i in found} == {
        str(row[0]) for row in query(store, "SELECT attempt_id FROM attempt")
    }


def test_members_are_grouped_by_bot_whatever_the_start_order(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    beat(store, START)
    for n, bot in enumerate((0, 1, 0, 1)):
        worker_row(store, bot, n + 1, START + n, running=True)
    found = [item.binding_id for item in warbands(store, START + MIN).items]
    assert found == sorted(found) and set(found) == set(bots)


def test_a_question_on_an_idle_row_waits_as_the_waits_read_says(tmp_path: Path) -> None:
    """A question card outlives its turn. The helper is one waiting member, never also resting,
    and it stays past 30 minutes for as long as `open_waits` lists it (FP-69-AC10)."""
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True)
    worker_row(store, 0, 1, START + MIN, running=False, needsInput=True)
    later = START + MIN + 2 * REST_MS
    beat(store, later)
    assert len(open_waits(store, later).items) == 1
    assert states(store, later) == [("waiting", START + MIN)]


def test_a_resting_helper_leaves_after_thirty_minutes(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    end = START + MIN
    run_worker(store, 0, 1, START, end)
    beat(store, end + REST_MS + 1)
    assert states(store, end + REST_MS) == [("resting", end)]
    assert states(store, end + REST_MS + 1) == []


def test_a_helper_that_never_ran_rests_and_then_leaves(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=False)
    beat(store, START + REST_MS + 1)
    assert states(store, START + MIN) == [("resting", START)]
    assert states(store, START + REST_MS + 1) == []


@pytest.mark.parametrize("facts", [{}, {"pendingApproval": True}], ids=["plain", "waiting"])
def test_a_running_helper_not_freshly_seen_is_unknown_and_then_leaves(
    tmp_path: Path, facts: dict[str, Any]
) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True, **facts)
    send(store, CoverageMark("close", START + 1, "disconnect"))
    beat(store, START + REST_MS + 1)
    assert states(store, START + REST_MS) == [("unknown", None)]
    assert states(store, START + REST_MS + 1) == []


def test_a_helper_not_seen_since_coverage_came_back_is_unknown(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True)
    send(store, CoverageMark("close", START + 1, "disconnect"))
    send(store, CoverageMark("open-covered", START + MIN))
    beat(store, START + MIN)
    assert states(store, START + MIN) == [("unknown", None)]
    worker_row(store, 0, 1, START + MIN + 1, running=True, lastActivityMs=START + MIN)
    assert states(store, START + MIN + 1) == [("working", None)]


def test_a_helper_that_runs_again_is_working_with_the_same_id(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + MIN)
    first = warbands(store, START + MIN).items[0]
    beat(store, START + 2 * MIN)
    worker_row(store, 0, 1, START + 2 * MIN, running=True)
    again = warbands(store, START + 2 * MIN).items
    assert [(i.member_id, i.state) for i in again] == [(first.member_id, "working")]


def test_a_rebuild_gives_the_same_members_and_states(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + MIN)
    worker_row(store, 0, 2, START + MIN, running=True)
    worker_row(store, 1, 3, START + MIN, running=True, needsInput=True)
    worker_row(store, 1, 4, START + MIN, running=False)
    before = warbands(store, START + MIN)
    assert len(before.items) == 4
    rebuild_projection(store, as_of_ms=START + MIN)
    assert warbands(store, START + MIN) == before


def test_two_hundred_and_one_members_are_cut_to_two_hundred(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    for n in range(MAX_MEMBERS):
        worker_row(store, 0, n + 1, START + n, running=True)
    assert warbands(store, START + MAX_MEMBERS).truncated is False
    worker_row(store, 0, MAX_MEMBERS + 1, START + MAX_MEMBERS, running=True)
    result = warbands(store, START + MAX_MEMBERS)
    assert (len(result.items), result.truncated) == (MAX_MEMBERS, True)


def test_a_bad_time_is_refused(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    with pytest.raises(StoreUsageError):
        warbands(store, -1)
