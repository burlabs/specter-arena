"""FP-36: a bot turn opens at its start event (`chat_status`, else `tool_call`), not at the first
`running` slot row. The two sequences below are Eric's own, replayed from a copy of his store
(2026-11-29, Crew 0.13.1): times keep the gaps they had, shifted so `E0` is the first row."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from backend.specter_arena.condition import condition_rules_v1, condition_rules_v2
from backend.specter_arena.store import (
    CoverageMark,
    ObservationIn,
    RosterPoll,
    RosterRowIn,
    Store,
    rebuild_projection,
    roster_page,
)
from backend.specter_arena.store.dmkey import build_dm_key
from backend.specter_arena.store.fold import (
    AttemptRow,
    BotStateRow,
    FoldObs,
    bot_turn_start_step,
    predates_event_start,
)

from .task_fakes import award_total, beat, covered_store, tasks
from .work_fakes import dm_key_of, installation, observe, query, send

GEN = "92d4be14"
E0 = 1_800_000_060_000
PLANNER, FULLSTACK, MATE, WAITING = 0, 1, 2, 3


def at(h: int, m: int, s: int, ms: int) -> int:
    """Eric's wall-clock time (21:03:30.070 is `E0`) as a store time."""
    return E0 + ((h * 3600 + m * 60 + s) - (21 * 3600 + 3 * 60 + 30)) * 1000 + ms - 70


def key(bot: int) -> str:
    return build_dm_key(dm_key_of(bot))


def row(store: Store, bot: int, ms: int, turn: int, *, running: bool) -> None:
    beat(store, ms)
    send(
        store,
        observe(store, key(bot), ms, running=running, turn=turn, turnGen=GEN, lastActivityMs=ms),
    )


def event(
    store: Store,
    bot: int,
    ms: int,
    event_type: str,
    *,
    turn: int | None = None,
    call: str | None = None,
    payload: dict[str, Any] | None = None,
) -> None:
    slot = key(bot)
    dedup = None
    if event_type == "chat_done":
        dedup = f"chat_done:{slot}:{GEN}:{turn}"
    elif call is not None:
        dedup = f"{event_type}:{slot}:{call}"
    beat(store, ms)
    send(
        store,
        ObservationIn(
            installation_id=installation(store),
            dm_key=slot,
            slot_key=slot,
            kind="event",
            event_type=event_type,
            received_at_ms=ms,
            payload=payload or {},
            turn=turn,
            turn_gen=GEN if event_type == "chat_done" else None,
            tool_call_id=call,
            dedup_key=dedup,
        ),
    )


def attempts(store: Store) -> list[tuple[Any, ...]]:
    return query(
        store,
        "SELECT attempt_id, started_ms, ended_ms, end_signal, running FROM attempt"
        " WHERE kind = 'bot-turn' ORDER BY started_seq",
    )


def seeded(tmp_path: Path, turns: tuple[int, ...]) -> Store:
    store, _ = covered_store(tmp_path, bots=len(turns))
    for bot, turn in enumerate(turns):
        row(store, bot, E0, turn, running=False)
    return store


def planner_test_one(store: Store) -> None:
    event(store, PLANNER, at(21, 10, 23, 268), "chat_status")
    event(
        store,
        PLANNER,
        at(21, 10, 26, 485),
        "context_usage",
        payload={"usedTokens": 1, "windowTokens": 9},
    )
    event(
        store,
        PLANNER,
        at(21, 10, 26, 502),
        "tool_call",
        call="toolu_01Lssi8whTnqy27ktr2ToP7M",
        payload={"isShell": True},
    )


def test_the_planner_task_starts_at_the_chat_status_and_lasts_about_95_seconds(
    tmp_path: Path,
) -> None:
    store = seeded(tmp_path, (0,))
    planner_test_one(store)

    open_task = tasks(store)
    assert len(open_task) == 1
    assert open_task[0][4:7] == (1, at(21, 10, 23, 268), None)

    row(store, PLANNER, at(21, 11, 40, 457), 1, running=True)
    row(store, PLANNER, at(21, 11, 58, 300), 1, running=False)
    event(store, PLANNER, at(21, 11, 58, 305), "chat_done", turn=1)

    (task,) = tasks(store)
    assert task[2:4] == ("credited", "clean-end")
    assert task[5] == at(21, 10, 23, 268)
    assert task[6] == at(21, 11, 58, 300)
    assert task[6] - task[5] == 95_032
    assert task[8] == 10
    (attempt,) = attempts(store)
    assert attempt[3] == "row-idle"


def test_the_four_sleeps_open_at_their_chat_status_not_at_the_late_rows(tmp_path: Path) -> None:
    store = seeded(tmp_path, (1, 3, 2, 4))
    starts = {
        PLANNER: at(22, 2, 47, 900),
        FULLSTACK: at(22, 2, 50, 469),
        MATE: at(22, 2, 53, 189),
        WAITING: at(22, 2, 55, 240),
    }
    calls = {
        PLANNER: at(22, 2, 50, 33),
        FULLSTACK: at(22, 2, 53, 322),
        MATE: at(22, 2, 55, 964),
        WAITING: at(22, 2, 58, 300),
    }
    for bot, started in sorted(starts.items(), key=lambda item: item[1]):
        event(store, bot, started, "chat_status")
    for bot, called in sorted(calls.items(), key=lambda item: item[1]):
        event(store, bot, called, "tool_call", call=f"toolu_{bot:02d}", payload={"isShell": True})

    opened = tasks(store)
    assert len(opened) == 4
    assert [task[5] for task in opened] == sorted(starts.values())
    assert all(task[4] == 1 for task in opened)
    assert at(22, 2, 47, 0) <= opened[0][5] <= opened[-1][5] <= at(22, 2, 58, 999)
    before = [(a[0], a[1]) for a in attempts(store)]

    late = at(22, 5, 31, 112)
    for bot, turn in ((PLANNER, 2), (FULLSTACK, 4), (MATE, 3), (WAITING, 5)):
        row(store, bot, late, turn, running=True)

    assert [(a[0], a[1]) for a in attempts(store)] == before
    assert [(task[0], task[5]) for task in tasks(store)] == [(task[0], task[5]) for task in opened]
    assert award_total(store) == 0


def test_a_late_row_in_the_same_batch_does_not_move_the_start_later(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    slot = key(PLANNER)
    started = at(21, 10, 23, 268)
    beat(store, started + 400)
    send(
        store,
        observe(store, slot, started + 400, running=True, turn=1, turnGen=GEN, lastActivityMs=1),
        ObservationIn(
            installation_id=installation(store),
            dm_key=slot,
            slot_key=slot,
            kind="event",
            event_type="chat_status",
            received_at_ms=started,
            payload={},
        ),
    )
    ((_, begun, _, _, _),) = attempts(store)
    assert begun == started
    assert tasks(store)[0][5] == started


def test_a_row_before_the_start_event_is_not_a_second_attempt(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    row(store, PLANNER, at(21, 10, 22, 0), 1, running=True)
    event(store, PLANNER, at(21, 10, 23, 268), "chat_status")
    assert len(attempts(store)) == 1
    assert attempts(store)[0][1] == at(21, 10, 22, 0)


def test_a_stale_idle_row_after_the_start_does_not_end_the_attempt(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    started = at(21, 10, 23, 268)
    event(store, PLANNER, started, "chat_status")
    send(
        store,
        observe(
            store, key(PLANNER), started + 50, running=False, turn=0, turnGen=GEN, lastActivityMs=7
        ),
    )
    ((_, begun, ended, _, running),) = attempts(store)
    assert (begun, ended, running) == (started, None, 1)

    row(store, PLANNER, at(21, 10, 24, 0), 1, running=True)
    row(store, PLANNER, at(21, 10, 40, 0), 1, running=False)
    assert len(attempts(store)) == 1
    assert attempts(store)[0][3] == "row-idle"
    assert attempts(store)[0][1] == started
    assert len(tasks(store)) == 1


def test_a_short_turn_with_no_running_row_ends_on_the_idle_row_of_the_next_turn_number(
    tmp_path: Path,
) -> None:
    store = seeded(tmp_path, (0,))
    started = at(21, 10, 23, 268)
    event(store, PLANNER, started, "chat_status")
    row(store, PLANNER, started + 5_000, 1, running=False)
    (task,) = tasks(store)
    assert task[2:4] == ("credited", "clean-end")
    assert task[6] - task[5] == 5_000
    assert task[8] == 3


def test_a_chat_done_ends_the_attempt_when_no_idle_row_comes(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    started = at(21, 10, 23, 268)
    event(store, PLANNER, started, "chat_status")
    event(store, PLANNER, started + 70_000, "chat_done", turn=1)
    (task,) = tasks(store)
    assert task[2:4] == ("credited", "clean-end")
    assert query(store, "SELECT end_signal FROM attempt WHERE kind = 'bot-turn'") == [
        ("chat_done",)
    ]
    assert task[8] == 10


def test_a_tool_call_opens_the_attempt_when_the_chat_status_was_missed(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    called = at(21, 10, 26, 502)
    event(store, PLANNER, called, "tool_call", call="toolu_a", payload={"isShell": False})
    event(store, PLANNER, called + 900, "tool_call", call="toolu_b", payload={"isShell": False})
    ((_, begun, _, _, running),) = attempts(store)
    assert (begun, running) == (called, 1)


def test_events_of_the_turn_that_just_ended_do_not_open_a_new_one(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    started = at(21, 10, 23, 268)
    event(store, PLANNER, started, "chat_status")
    row(store, PLANNER, started + 70_000, 1, running=True)
    slot = key(PLANNER)
    ended = started + 80_000
    beat(store, ended)
    send(
        store,
        observe(store, slot, ended, running=False, turn=1, turnGen=GEN, lastActivityMs=ended),
        ObservationIn(
            installation_id=installation(store),
            dm_key=slot,
            slot_key=slot,
            kind="event",
            event_type="tool_call",
            received_at_ms=ended - 3_000,
            payload={"isShell": True},
            tool_call_id="toolu_last",
            dedup_key=f"tool_call:{slot}:toolu_last",
        ),
    )
    assert len(attempts(store)) == 1
    assert attempts(store)[0][4] == 0
    assert len(tasks(store)) == 1


def test_a_start_with_no_end_is_never_credited_and_stays_open(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    event(store, PLANNER, at(21, 10, 23, 268), "chat_status")
    beat(store, at(21, 30, 0, 0))
    assert tasks(store)[0][2:5] == ("open", None, 1)
    assert award_total(store) == 0


def test_a_start_over_a_coverage_gap_closes_not_credited(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    started = at(21, 10, 23, 268)
    event(store, PLANNER, started, "chat_status")
    send(store, CoverageMark("close", started + 1_000, "disconnect"))
    send(store, CoverageMark("open-covered", started + 2_000))
    row(store, PLANNER, started + 90_000, 1, running=False)
    (task,) = tasks(store)
    assert task[2:4] == ("not-credited", "coverage-gap")
    assert award_total(store) == 0


def test_the_projection_rebuilds_to_the_same_attempt(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    planner_test_one(store)
    row(store, PLANNER, at(21, 11, 40, 457), 1, running=True)
    row(store, PLANNER, at(21, 11, 58, 300), 1, running=False)
    event(store, PLANNER, at(21, 11, 58, 305), "chat_done", turn=1)
    before = attempts(store)
    rebuild_projection(store, as_of_ms=at(21, 12, 0, 0))
    assert attempts(store) == before


def present(store: Store, ms: int) -> None:
    beat(store, ms)
    send(store, RosterPoll(True, ms, (RosterRowIn("memory-bot0", "bot0", None, None, None),)))


def test_the_roster_is_working_from_the_start_event(tmp_path: Path) -> None:
    store = seeded(tmp_path, (0,))
    as_of = at(21, 10, 27, 0)
    present(store, E0 + 1)
    beat(store, as_of)
    idle = roster_page(store, cursor=None, limit=10, as_of_ms=as_of).items[0]
    assert idle.turn_started_ms is None
    assert condition_rules_v1(idle, as_of).state == "settled"

    planner_test_one(store)
    found = roster_page(store, cursor=None, limit=10, as_of_ms=as_of).items[0]
    assert found.facts is not None and found.facts.running is False
    assert found.turn_started_ms == at(21, 10, 23, 268)
    for rules in (condition_rules_v1, condition_rules_v2):
        working = rules(found, as_of)
        assert (working.state, working.reason_code, working.basis) == (
            "working",
            "running",
            "event",
        )
        assert working.source_time_ms is None
        assert working.observed_at_ms == at(21, 10, 26, 502)

    row(store, PLANNER, at(21, 11, 40, 457), 1, running=True)
    beat(store, as_of + 80_000)
    confirmed = roster_page(store, cursor=None, limit=10, as_of_ms=as_of + 80_000).items[0]
    assert condition_rules_v1(confirmed, as_of + 80_000).basis == "row"

    row(store, PLANNER, at(21, 11, 58, 300), 1, running=False)
    beat(store, as_of + 100_000)
    done = roster_page(store, cursor=None, limit=10, as_of_ms=as_of + 100_000).items[0]
    assert done.turn_started_ms is None
    assert condition_rules_v1(done, as_of + 100_000).state == "settled"


def test_an_uncovered_bot_is_unknown_even_with_a_start_event(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path, bots=1, covered=False)
    row(store, PLANNER, E0, 0, running=False)
    event(store, PLANNER, at(21, 10, 23, 268), "chat_status")
    found = roster_page(store, cursor=None, limit=10, as_of_ms=at(21, 10, 24, 0)).items[0]
    assert condition_rules_v1(found, at(21, 10, 24, 0)).state == "unknown"


def obs(received: int, seq: int = 9, turn: int | None = None, gen: str | None = None) -> FoldObs:
    return FoldObs(
        seq=seq,
        binding_id="bnd_x",
        dm_key="dm",
        slot_key="dm",
        kind="event",
        event_type="chat_status",
        turn=turn,
        turn_gen=gen,
        received_at_ms=received,
        fact_digest=None,
        payload={},
    )


def open_attempt(started: int) -> AttemptRow:
    return AttemptRow(
        "att_" + "a" * 24, "bnd_x", "bot-turn", "dm", started, 3, None, None, None, True
    )


def test_the_start_step_never_moves_a_start_later_or_reopens_an_ended_turn() -> None:
    assert bot_turn_start_step(open_attempt(100), None, obs(150)) is None
    assert bot_turn_start_step(open_attempt(100), None, obs(100)) is None
    moved = bot_turn_start_step(open_attempt(100), 50, obs(80))
    assert (
        moved is not None
        and moved.started_ms == 80
        and moved.attempt_id == open_attempt(1).attempt_id
    )
    assert bot_turn_start_step(open_attempt(100), 90, obs(80)) is None
    assert bot_turn_start_step(None, 90, obs(90)) is None
    assert bot_turn_start_step(None, 90, obs(70)) is None
    opened = bot_turn_start_step(None, 90, obs(91))
    assert opened is not None and opened.started_ms == 91 and opened.running


@pytest.mark.parametrize(
    ("running", "prior_running", "turn", "gen", "attempt", "expected"),
    [
        (False, False, 4, GEN, True, True),
        (False, None, 4, GEN, True, True),
        (False, True, 4, GEN, True, False),
        (False, False, 5, GEN, True, False),
        (False, False, 4, "other", True, False),
        (False, False, None, GEN, True, False),
        (True, False, 4, GEN, True, False),
        (False, False, 4, GEN, False, False),
    ],
)
def test_an_idle_row_predates_the_start_only_while_it_repeats_the_old_turn(
    running: bool,
    prior_running: bool | None,
    turn: int | None,
    gen: str,
    attempt: bool,
    expected: bool,
) -> None:
    previous = BotStateRow("bnd_x", "dm", running=prior_running, turn=4, turn_gen=GEN)
    found = predates_event_start(
        previous, obs(10, turn=turn, gen=gen), running, open_attempt(5) if attempt else None
    )
    assert found is expected
    assert predates_event_start(None, obs(10, turn=4, gen=GEN), False, open_attempt(5)) is False
