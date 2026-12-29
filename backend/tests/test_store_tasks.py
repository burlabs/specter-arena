"""FP-22 automatic tasks: creation from attempts, the close-out rule, credit once, reopen,
backfill, idempotence, the short bot turn (FP-34) and the guards that keep app-internal slots
out. The rules are PA-3 items 2 to 4; the bounty is `xp-policy-3`."""

import logging
import sqlite3
from pathlib import Path
from typing import Any

import pytest

from backend.specter_arena.store import (
    BindingSeen,
    CoverageMark,
    encode_cursor,
    open_store,
    rebuild_projection,
    set_paused,
    start_run,
)
from backend.specter_arena.store import tasks as task_module
from backend.specter_arena.store.dmkey import build_dm_key
from backend.specter_arena.store.migrate import load_migrations
from backend.specter_arena.store.owed_answer import owed_answer_reason
from backend.specter_arena.store.tasks import (
    close_reason_for,
    entry_id_for,
    get_task,
    reclose_waiting_at_end,
    run_sweep,
    task_id_for,
    task_page,
)
from backend.specter_arena.store.xp_policy import size_class, task_bounty

from .task_fakes import (
    MIN,
    RUN,
    T0,
    award_total,
    beat,
    bot_turn_rows,
    covered_store,
    run_worker,
    tasks,
    worker_row,
)
from .work_fakes import dm_key_of, observe, query, send, table_hash

PACKAGED = load_migrations()
START = T0 + 10


def only(store: Any) -> tuple[Any, ...]:
    found = tasks(store)
    assert len(found) == 1, found
    return found[0]


def hashes(store: Any) -> tuple[str, str]:
    return table_hash(store, "task"), table_hash(store, "task_xp_entry")


def page(store: Any, as_of: int, **kwargs: Any) -> Any:
    args: dict[str, Any] = {"state": None, "binding_id": None, "cursor": None, "limit": None}
    args.update(kwargs)
    return task_page(store, as_of_ms=as_of, **args)


# ---- policy ---------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("run_ms", "xp"),
    [
        (0, 10),
        (119_999, 10),
        (120_000, 11),
        (239_999, 11),
        (600_000, 15),
        (2_399_999, 29),
        (2_400_000, 30),
        (10**12, 30),
    ],
)
def test_a_worker_earns_ten_plus_one_per_full_two_minutes_capped_at_thirty(
    run_ms: int, xp: int
) -> None:
    assert task_bounty("worker", run_ms) == xp


@pytest.mark.parametrize(
    ("run_ms", "xp"),
    [
        (0, 3),
        (5_000, 3),
        (59_999, 3),
        (60_000, 10),
        (119_999, 10),
        (120_000, 11),
        (10**12, 30),
    ],
)
def test_a_bot_turn_under_sixty_seconds_earns_a_flat_three_and_the_rest_the_same_formula(
    run_ms: int, xp: int
) -> None:
    assert task_bounty("bot-turn", run_ms) == xp


@pytest.mark.parametrize("bad", [-1, True, 1.5, "1"])
def test_the_bounty_refuses_a_bad_run_time(bad: Any) -> None:
    with pytest.raises(Exception, match="run time"):
        task_bounty("worker", bad)


@pytest.mark.parametrize(
    ("run_ms", "label"),
    [
        (0, "small"),
        (119_999, "small"),
        (120_000, "medium"),
        (899_999, "medium"),
        (900_000, "large"),
        (10**9, "large"),
    ],
)
def test_the_size_class_thresholds(run_ms: int, label: str) -> None:
    assert size_class(run_ms) == label


def test_task_and_entry_ids_are_hashes_of_the_attempt_and_stable() -> None:
    attempt = "att_" + "a" * 24
    assert task_id_for(attempt) == task_id_for(attempt)
    assert task_id_for(attempt).startswith("tsk_") and len(task_id_for(attempt)) == 28
    assert task_id_for(attempt) != task_id_for("att_" + "b" * 24)
    assert entry_id_for(task_id_for(attempt)).startswith("txe_")


def test_the_close_out_rule_orders_its_reasons() -> None:
    assert close_reason_for("worker", "row-idle", False, False) == "clean-end"
    assert close_reason_for("bot-turn", "chat_done", False, False) == "clean-end"
    assert close_reason_for("worker", "chat_done", False, False) == "unknown-terminal"
    assert close_reason_for("worker", None, False, False) == "unknown-terminal"
    assert close_reason_for("worker", "row-idle", None, False) == "unknown-terminal"
    assert close_reason_for("worker", "row-idle", False, True) == "coverage-gap"
    assert close_reason_for("worker", "row-idle", True, False) == "waiting-at-end"
    assert close_reason_for("worker", "row-idle", True, True) == "coverage-gap"
    assert close_reason_for("worker", "other", True, True) == "unknown-terminal"


# ---- creation and close-out -----------------------------------------------------------------


def test_a_worker_that_ends_cleanly_becomes_a_credited_task_with_one_award(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000)
    task_id, kind, state, reason, running, started, ended, closed, amount = only(store)
    assert (kind, state, reason, running) == ("worker", "credited", "clean-end", 0)
    assert (started, ended, closed, amount) == (START, START + 30_000, START + 30_000, 10)
    award = query(store, "SELECT task_id, binding_id, amount, policy_version FROM task_xp_entry")
    assert award == [(task_id, bots[0], 10, "xp-policy-3")]
    assert query(store, "SELECT count(*) FROM xp_entry") == [(0,)]


def test_a_six_minute_worker_earns_thirteen(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 6 * MIN)
    assert only(store)[8] == 13


def test_a_ninety_minute_worker_is_capped_at_thirty(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 90 * MIN)
    assert only(store)[8] == 30


def test_a_running_worker_is_an_open_task_with_no_award(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True)
    task_id, _, state, reason, running, _, ended, closed, amount = only(store)
    assert (state, reason, running, ended, closed, amount) == ("open", None, 1, None, None, None)
    assert award_total(store) == 0
    assert task_id == task_id_for(str(query(store, "SELECT attempt_id FROM attempt")[0][0]))


def test_a_task_ending_with_a_question_card_open_is_not_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000, needsInput=True)
    row = only(store)
    assert (row[2], row[3], row[7], row[8]) == (
        "not-credited",
        "waiting-at-end",
        START + 30_000,
        None,
    )
    assert award_total(store) == 0


@pytest.mark.parametrize("flags", [{"waitingForInput": True}, {"hasOptions": True}])
def test_the_flags_every_finished_reply_sets_do_not_block_credit(
    tmp_path: Path, flags: Any
) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000, **flags)
    bot_turn_rows(store, 1, 1, START, START + 2 * MIN, **flags)
    assert [row[2:4] for row in tasks(store)] == [("credited", "clean-end")] * 2
    assert award_total(store) == 10 + 11


def test_the_real_payload_of_a_finished_turn_is_credited_with_xp(tmp_path: Path) -> None:
    """The last row of both tasks in the owner's store on 2026-11-28."""
    store, _ = covered_store(tmp_path)
    finished = {
        "pendingApproval": False,
        "needsInput": False,
        "waitStatePresent": False,
        "waitingForInput": True,
    }
    run_worker(store, 0, 1, START, START + 3 * MIN, **finished)
    row = only(store)
    assert (row[2], row[3], row[8]) == ("credited", "clean-end", 11)
    assert query(store, "SELECT waiting_at_end FROM task") == [(0,)]


def test_a_pending_approval_counts_only_on_a_running_final_row(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(
        store, 0, 1, START, START + 2 * MIN, end="chat-done", start_facts={"pendingApproval": True}
    )
    assert only(store)[2:4] == ("not-credited", "waiting-at-end")
    run_worker(store, 1, 1, START, START + 30_000, pendingApproval=True)
    by_kind = {row[1]: row[2:4] for row in tasks(store)}
    assert by_kind == {
        "bot-turn": ("not-credited", "waiting-at-end"),
        "worker": ("credited", "clean-end"),
    }


def test_a_question_card_on_a_running_final_row_is_waiting(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(
        store, 0, 1, START, START + 2 * MIN, end="chat-done", start_facts={"needsInput": True}
    )
    assert only(store)[2:4] == ("not-credited", "waiting-at-end")


def test_a_flag_set_earlier_but_clear_at_the_end_does_not_block_credit(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True, pendingApproval=True)
    worker_row(store, 0, 1, START + 10, running=True)
    beat(store, START + 20)
    worker_row(store, 0, 1, START + 20, running=False)
    assert only(store)[2:4] == ("credited", "clean-end")


def test_a_gap_over_the_attempt_means_not_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True)
    send(store, CoverageMark("close", START + 10, "disconnect"))
    send(store, CoverageMark("open-covered", START + 20))
    beat(store, START + 30)
    worker_row(store, 0, 1, START + 30, running=False)
    assert only(store)[2:4] == ("not-credited", "coverage-gap")
    assert award_total(store) == 0


def test_an_attempt_the_collector_never_covered_is_not_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path, covered=False)
    run_worker(store, 0, 1, START, START + 30)
    assert only(store)[2:4] == ("not-credited", "coverage-gap")


def test_a_gap_that_ends_before_the_attempt_starts_does_not_matter(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path, covered=False)
    send(store, CoverageMark("open-covered", T0 - 1))
    send(store, CoverageMark("close", T0 + 1, "disconnect"))
    send(store, CoverageMark("open-covered", T0 + 5))
    run_worker(store, 0, 1, START, START + 30)
    assert only(store)[2:4] == ("credited", "clean-end")


def test_an_unknown_terminal_state_is_not_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    set_paused(store, True, T0)
    run_worker(store, 0, 1, START, START + 30)
    assert tasks(store) == []
    with store.write() as conn:
        conn.execute("UPDATE attempt SET end_signal = 'mystery'")
    set_paused(store, False, T0 + 1)
    assert run_sweep(store, START + 40) == 1
    assert only(store)[2:4] == ("not-credited", "unknown-terminal")


def test_an_ended_attempt_whose_closing_row_is_gone_is_unknown_terminal(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    set_paused(store, True, T0)
    bot_turn_rows(store, 1, 1, START - 5, START - 4)  # observation 1 belongs to another slot
    run_worker(store, 0, 1, START, START + 30)
    with store.write() as conn:
        conn.execute("UPDATE attempt SET ended_seq = 1 WHERE kind = 'worker'")
    set_paused(store, False, T0 + 1)
    run_sweep(store, START + 40)
    workers = [row for row in tasks(store) if row[1] == "worker"]
    assert [row[2:4] for row in workers] == [("not-credited", "unknown-terminal")]


# ---- bot turns ------------------------------------------------------------------------------


def test_a_five_second_bot_turn_is_a_credited_task_with_the_small_award(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START + 5_000)
    task_id, kind, state, reason, running, _, ended, closed, amount = only(store)
    assert (kind, state, reason, running) == ("bot-turn", "credited", "clean-end", 0)
    assert (ended, closed, amount) == (START + 5_000, START + 5_000, 3)
    award = query(store, "SELECT task_id, binding_id, amount, policy_version FROM task_xp_entry")
    assert award == [(task_id, bots[0], 3, "xp-policy-3")]


def test_a_bot_turn_of_fifty_nine_seconds_earns_three_and_sixty_one_earns_ten(
    tmp_path: Path,
) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START + 59_999)
    bot_turn_rows(store, 0, 2, START + 70_000, START + 70_000 + 61_000)
    assert [(row[1], row[2], row[8]) for row in tasks(store)] == [
        ("bot-turn", "credited", 3),
        ("bot-turn", "credited", 10),
    ]
    assert award_total(store) == 13


def test_a_bot_turn_of_exactly_sixty_seconds_is_a_credited_task(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START + 60_000)
    row = only(store)
    assert row[1:4] == ("bot-turn", "credited", "clean-end") and row[8] == 10


def test_a_zero_length_bot_turn_is_still_a_credited_task(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START)
    row = only(store)
    assert row[1:4] == ("bot-turn", "credited", "clean-end") and row[8] == 3


def test_a_short_bot_turn_with_a_real_question_card_is_not_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START + 5_000, needsInput=True)
    bot_turn_rows(
        store,
        1,
        1,
        START + 10_000,
        START + 15_000,
        end="chat-done",
        start_facts={"pendingApproval": True},
    )
    assert [row[2:4] for row in tasks(store)] == [("not-credited", "waiting-at-end")] * 2
    assert award_total(store) == 0


def test_a_short_bot_turn_over_a_coverage_gap_is_not_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, None)
    send(store, CoverageMark("close", START + 1_000, "disconnect"))
    send(store, CoverageMark("open-covered", START + 2_000))
    beat(store, START + 5_000)
    key = build_dm_key(dm_key_of(0))
    idle: dict[str, Any] = {
        "turn": 1,
        "turnGen": "cd01",
        "lastActivityMs": START + 5_000,
        "running": False,
    }
    send(store, observe(store, key, START + 5_000, **idle))
    assert only(store)[2:4] == ("not-credited", "coverage-gap")
    assert award_total(store) == 0


def test_a_short_bot_turn_the_collector_never_covered_is_not_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path, covered=False)
    bot_turn_rows(store, 0, 1, START, START + 5_000)
    assert only(store)[2:4] == ("not-credited", "coverage-gap")


def test_short_turn_credit_is_written_once_when_the_sweep_runs_again(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START + 5_000)
    before = hashes(store)
    for at in (START + 10_000, START + 10 * MIN):
        assert run_sweep(store, at) == 0
    assert hashes(store) == before
    assert award_total(store) == 3


def short_turns(store: Any, bot: int, first: int, count: int, step: int = 5_000) -> None:
    for number in range(count):
        at = START + first + number * step
        bot_turn_rows(store, bot, first + number + 1, at, at + 1_000)


def test_a_bot_gets_at_most_six_short_turn_tasks_in_a_rolling_hour(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    short_turns(store, 0, 0, 10)
    assert len(tasks(store)) == 6
    assert award_total(store) == 18
    assert run_sweep(store, START + 10 * MIN) == 0
    assert len(tasks(store)) == 6


def test_the_cap_is_per_bot_and_does_not_touch_workers_or_long_turns(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    short_turns(store, 0, 0, 8)
    short_turns(store, 1, 100, 3)
    run_worker(store, 0, 77, START + 50_000, START + 51_000)
    bot_turn_rows(store, 0, 99, START + 60_000, START + 125_000)
    by = [(row[1], row[8]) for row in tasks(store)]
    assert by.count(("bot-turn", 3)) == 6 + 3
    assert ("worker", 10) in by and ("bot-turn", 10) in by


def test_a_short_turn_over_the_cap_gets_no_task_row_and_the_next_hour_is_free(
    tmp_path: Path,
) -> None:
    store, _ = covered_store(tmp_path)
    short_turns(store, 0, 0, 7)
    assert len(tasks(store)) == 6
    later = 61 * MIN
    bot_turn_rows(store, 0, 50, START + later, START + later + 1_000)
    assert len(tasks(store)) == 7
    assert award_total(store) == 21


def test_a_turn_over_the_cap_that_runs_on_to_a_minute_becomes_a_task(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    short_turns(store, 0, 0, 6)
    bot_turn_rows(store, 0, 60, START + 40_000, None)
    assert len(tasks(store)) == 6
    beat(store, START + 40_000 + 60_000)
    assert len(tasks(store)) == 7
    assert tasks(store)[-1][2] == "open"


def test_a_short_turn_that_ended_long_ago_is_not_back_filled(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    set_paused(store, True, T0)
    short_turns(store, 0, 0, 2)
    set_paused(store, False, T0 + 1)
    assert run_sweep(store, START + 3 * 60 * MIN) == 0
    assert tasks(store) == []
    assert len(query(store, "SELECT 1 FROM attempt WHERE kind = 'bot-turn'")) == 2


def test_the_store_itself_refuses_a_seventh_short_award_in_an_hour(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    short_turns(store, 0, 0, 6)
    with store.write() as conn:
        conn.execute(
            "INSERT INTO task (task_id, attempt_id, binding_id, kind, started_ms, ended_ms,"
            " running, end_signal, state, created_ms, updated_ms)"
            " VALUES (?, ?, ?, 'bot-turn', ?, ?, 0, 'row-idle', 'open', 1, 1)",
            ("tsk_" + "e" * 24, "att_" + "e" * 24, bots[0], START + 55_000, START + 56_000),
        )
        with pytest.raises(sqlite3.IntegrityError, match="at most 6"):
            conn.execute(
                "INSERT INTO task_xp_entry (entry_id, task_id, binding_id, amount, policy_version,"
                " created_ms) VALUES (?, ?, ?, 3, 'xp-policy-3', 1)",
                ("txe_" + "e" * 24, "tsk_" + "e" * 24, bots[0]),
            )


def test_a_short_worker_still_earns_the_worker_amount(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 5_000)
    row = only(store)
    assert row[1:4] == ("worker", "credited", "clean-end") and row[8] == 10


def test_a_bot_turn_closed_by_chat_done_is_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START + 3 * MIN, end="chat-done")
    row = only(store)
    assert row[2:4] == ("credited", "clean-end") and row[8] == 11


def test_a_running_bot_turn_is_an_open_task_from_its_first_row_and_closes_when_it_ends(
    tmp_path: Path,
) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, None)
    assert only(store)[1:3] == ("bot-turn", "open")
    beat(store, START + 5_000)
    key = build_dm_key(dm_key_of(0))
    idle: dict[str, Any] = {
        "turn": 1,
        "turnGen": "cd01",
        "lastActivityMs": START + 5_000,
        "running": False,
    }
    send(store, observe(store, key, START + 5_000, **idle))
    row = only(store)
    assert row[1:4] == ("bot-turn", "credited", "clean-end") and row[8] == 3


def test_a_bot_turn_ending_with_a_question_pending_is_not_credited(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    bot_turn_rows(store, 0, 1, START, START + 2 * MIN, needsInput=True)
    assert only(store)[2:4] == ("not-credited", "waiting-at-end")


# ---- credit once, reopen --------------------------------------------------------------------


def test_a_credited_task_whose_worker_runs_again_earns_nothing_more(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000)
    first = only(store)
    assert first[2] == "credited"
    beat(store, START + 40_000)
    worker_row(store, 0, 1, START + 40_000, running=True)
    again = only(store)
    assert again[2:4] == ("credited", "clean-end") and again[4] == 1 and again[6] is None
    assert again[7] == first[7]
    beat(store, START + 6 * MIN)
    worker_row(store, 0, 1, START + 6 * MIN, running=False)
    last = only(store)
    assert last[2:4] == ("credited", "clean-end") and last[4] == 0
    assert last[6] == START + 6 * MIN and last[7] == first[7] and last[8] == 10
    assert award_total(store) == 10
    assert query(store, "SELECT count(*) FROM task_xp_entry") == [(1,)]


def test_a_not_credited_task_is_judged_again_and_credited_once_at_its_next_end(
    tmp_path: Path,
) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000, needsInput=True)
    assert only(store)[2:4] == ("not-credited", "waiting-at-end")
    beat(store, START + 40_000)
    worker_row(store, 0, 1, START + 40_000, running=True)
    assert only(store)[2:4] == ("open", None)
    beat(store, START + 5 * MIN)
    worker_row(store, 0, 1, START + 5 * MIN, running=False)
    row = only(store)
    assert row[2:4] == ("credited", "clean-end") and row[8] == 12
    assert row[7] == START + 5 * MIN
    assert award_total(store) == 12


def test_a_not_credited_task_that_ends_again_between_sweeps_is_still_judged(
    tmp_path: Path,
) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000, needsInput=True)
    set_paused(store, True, START + 31_000)
    worker_row(store, 0, 1, START + 40_000, running=True)
    beat(store, START + 50_000)
    worker_row(store, 0, 1, START + 50_000, running=False)
    set_paused(store, False, START + 51_000)
    run_sweep(store, START + 52_000)
    assert only(store)[2:4] == ("credited", "clean-end")


def test_each_task_is_credited_to_its_own_bot(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 1000)
    run_worker(store, 0, 2, START + 2000, START + 3000)
    run_worker(store, 1, 3, START + 4000, START + 5000)
    assert len(tasks(store)) == 3
    by_bot = query(
        store,
        "SELECT binding_id, count(*), sum(amount) FROM task_xp_entry GROUP BY binding_id"
        " ORDER BY binding_id",
    )
    assert by_bot == sorted([(bots[0], 2, 20), (bots[1], 1, 10)])


# ---- sweep behaviour ------------------------------------------------------------------------


def test_a_second_sweep_writes_nothing(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000)
    before = hashes(store)
    assert run_sweep(store, START + 90_000) == 0
    assert hashes(store) == before


def test_the_sweep_does_nothing_while_the_collector_is_paused(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    set_paused(store, True, T0)
    run_worker(store, 0, 1, START, START + 30_000)
    assert run_sweep(store, START + 40_000) == 0
    assert tasks(store) == []
    set_paused(store, False, T0 + 1)
    assert run_sweep(store, START + 40_000) == 1
    assert only(store)[2] == "credited"


def test_rebuilding_the_projection_changes_no_task_and_no_award(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000)
    run_worker(store, 0, 2, START + 40_000, START + 50_000, needsInput=True)
    bot_turn_rows(store, 1, 1, START, START + 2 * MIN)
    before = hashes(store)
    rebuild_projection(store, as_of_ms=START + 10 * MIN)
    assert run_sweep(store, START + 10 * MIN) == 0
    assert hashes(store) == before
    assert len(tasks(store)) == 3


def test_tasks_and_awards_survive_the_loss_of_their_attempts(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 30_000)
    before = hashes(store)
    with store.write() as conn:
        conn.execute("DELETE FROM attempt")
    assert run_sweep(store, START + 90_000) == 0
    assert hashes(store) == before
    assert [v.state for v in page(store, START + 90_000).items] == ["credited"]


def test_the_first_sweep_backfills_retained_attempts_with_the_same_rule(tmp_path: Path) -> None:
    data = tmp_path / "data"
    old = open_store(data, migrations=PACKAGED[:9])
    start_run(old, run_id=RUN, now_ms=T0 - 1)
    send(old, BindingSeen(dm_key_of(0), T0), CoverageMark("open-covered", T0 - 1))
    run_worker(old, 0, 1, START, START + 3 * MIN)
    run_worker(old, 0, 2, START + 4 * MIN, START + 5 * MIN, needsInput=True)
    bot_turn_rows(old, 0, 1, START + 6 * MIN, START + 6 * MIN + 10)
    assert len(query(old, "SELECT 1 FROM attempt")) == 3
    old.close()
    migrated = open_store(data)
    try:
        assert query(migrated, "SELECT count(*) FROM task") == [(0,)]
        assert run_sweep(migrated, START + 7 * MIN) == 3
        got = tasks(migrated)
        assert [(r[1], r[2], r[3], r[8]) for r in got] == [
            ("worker", "credited", "clean-end", 11),
            ("worker", "not-credited", "waiting-at-end", None),
            ("bot-turn", "credited", "clean-end", 3),
        ]
        assert [r[7] for r in got] == [START + 3 * MIN, START + 5 * MIN, START + 6 * MIN + 10]
        assert run_sweep(migrated, START + 8 * MIN) == 0
    finally:
        migrated.close()


# ---- what never becomes a task --------------------------------------------------------------


def test_slots_that_are_not_a_bots_own_turn_or_a_worker_never_become_tasks(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    dm = str(query(store, "SELECT dm_key FROM bot_binding ORDER BY binding_seq")[0][0])
    rows = [
        ("att_" + "1" * 24, "bot-turn", "chat-9-1"),
        ("att_" + "2" * 24, "worker", dm),
        ("att_" + "3" * 24, "summoning", "chat-9-2"),
        ("att_" + "4" * 24, "chat", dm),
    ]
    with store.write() as conn:
        for number, (attempt_id, kind, slot) in enumerate(rows, start=1):
            conn.execute(
                "INSERT INTO attempt (attempt_id, binding_id, kind, slot_key, started_ms,"
                " started_seq, ended_ms, ended_seq, end_signal, running)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'row-idle', 0)",
                (attempt_id, bots[0], kind, slot, START, number, START + 5 * MIN, number),
            )
    assert run_sweep(store, START + 6 * MIN) == 0
    assert tasks(store) == []


# ---- clock-dependent reads ------------------------------------------------------------------


def test_a_running_task_grows_with_the_clock_and_never_shrinks(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True)
    seen = []
    for at in (START + 1, START + 119_999, START + 120_000, START + 899_999, START + 900_000):
        view = page(store, at, state="open").items[0]
        seen.append((view.run_ms, view.size_class))
    assert seen == [
        (1, "small"),
        (119_999, "small"),
        (120_000, "medium"),
        (899_999, "medium"),
        (900_000, "large"),
    ]
    assert only(store)[6] is None


def test_an_ended_task_has_a_fixed_run_time_whatever_the_clock(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 3 * MIN)
    for at in (START + 4 * MIN, START + 100 * MIN):
        view = page(store, at).items[0]
        assert (view.run_ms, view.size_class, view.attempt_state) == (3 * MIN, "medium", "ended")
        assert view.xp_credited == 11 and view.closed_ms == START + 3 * MIN


def test_a_task_running_with_a_stale_feed_is_open_with_attempt_state_unknown(
    tmp_path: Path,
) -> None:
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=True)
    fresh = page(store, START + 1000).items[0]
    stale = page(store, START + 5 * MIN).items[0]
    assert (fresh.state, fresh.attempt_state) == ("open", "working")
    assert (stale.state, stale.attempt_state) == ("open", "unknown")


def test_paging_orders_by_update_time_then_id_and_filters(tmp_path: Path) -> None:
    store, bots = covered_store(tmp_path)
    for number in range(1, 31):
        run_worker(store, number % 2, number, START + number * 100, START + number * 100 + 10)
    first = page(store, T0 + MIN)
    assert len(first.items) == 25 and first.next_cursor is not None
    second = page(store, T0 + MIN, cursor=first.next_cursor)
    assert len(second.items) == 5 and second.next_cursor is None
    every = [*first.items, *second.items]
    assert [v.updated_ms for v in every] == sorted((v.updated_ms for v in every), reverse=True)
    assert len({v.task_id for v in every}) == 30
    mine = page(store, T0 + MIN, state="credited", binding_id=bots[0], limit=100)
    assert len(mine.items) == 15 and {v.binding_id for v in mine.items} == {bots[0]}
    assert page(store, T0 + MIN, state="open").items == ()


def test_get_task_and_its_errors(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    run_worker(store, 0, 1, START, START + 10)
    task_id = str(only(store)[0])
    assert get_task(store, task_id, as_of_ms=T0 + MIN).task_id == task_id
    for bad in ("tsk_" + "0" * 24, "nope", "tsk_" + "A" * 24):
        with pytest.raises(Exception, match="unknown-task"):
            get_task(store, bad, as_of_ms=T0 + MIN)
    with pytest.raises(Exception, match="as_of_ms"):
        get_task(store, task_id, as_of_ms=0)
    with pytest.raises(Exception, match="state"):
        page(store, 1, state="done")
    with pytest.raises(Exception, match="as_of_ms"):
        page(store, 0)
    with pytest.raises(Exception, match="cursor"):
        page(store, 1, cursor="zzz")
    for forged in (encode_cursor([-1, "tsk_" + "a" * 24]), encode_cursor([1, "nope"])):
        with pytest.raises(Exception, match="cursor"):
            page(store, 1, cursor=forged)


# ---- failure isolation ----------------------------------------------------------------------


def test_a_failing_sweep_loses_neither_the_batch_nor_the_heartbeat(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    store, _ = covered_store(tmp_path)

    def broken(conn: sqlite3.Connection, now_ms: int) -> int:
        conn.execute("UPDATE collector_setting SET revision = revision + 100")
        raise sqlite3.OperationalError("disk is on fire")

    monkeypatch.setattr(task_module, "sweep_tasks", broken)
    revision = query(store, "SELECT revision FROM collector_setting")[0][0]
    with caplog.at_level(logging.WARNING, logger="specter_arena.store.tasks"):
        worker_row(store, 0, 1, START, running=True)
        beat(store, START + 5)
    assert len(query(store, "SELECT 1 FROM observation WHERE slot_key LIKE 'chat-%'")) == 1
    assert len(query(store, "SELECT 1 FROM attempt")) == 1
    after = query(store, "SELECT revision FROM collector_setting")[0][0]
    assert 0 < after - revision < 100
    assert "OperationalError" in caplog.text and "disk is on fire" not in caplog.text


# ---- the owed-answer rule is shared with the roster condition --------------------------------


@pytest.mark.parametrize(
    ("running", "approval", "question", "expected"),
    [
        (True, True, False, "approval-pending"),
        (False, True, False, None),
        (None, True, False, None),
        (True, False, True, "question-pending"),
        (False, False, True, "question-pending"),
        (True, True, True, "approval-pending"),
        (True, False, False, None),
        (None, None, None, None),
    ],
)
def test_owed_answer_reason_follows_the_roster_rule(
    running: bool | None, approval: bool | None, question: bool | None, expected: str | None
) -> None:
    assert (
        owed_answer_reason(running=running, pending_approval=approval, needs_input=question)
        == expected
    )


# ---- judging stale waiting-at-end tasks again -----------------------------------------------


def stale_waiting_store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, **end_facts: Any) -> Any:
    """A store holding one task closed `waiting-at-end` the way a close-out that counted any flag
    would have closed it, over real evidence rows."""
    store, _ = covered_store(tmp_path)
    with monkeypatch.context() as patch:
        patch.setattr(task_module, "_waiting_at_end", lambda conn, found: True)
        run_worker(store, 0, 1, START, START + 3 * MIN, **end_facts)
    assert only(store)[2:4] == ("not-credited", "waiting-at-end")
    return store


def test_a_stale_waiting_at_end_task_is_credited_once_by_the_next_sweep(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    store = stale_waiting_store(tmp_path, monkeypatch, waitingForInput=True)
    assert award_total(store) == 0
    assert run_sweep(store, START + 10 * MIN) == 1
    row = only(store)
    assert row[2:4] == ("credited", "clean-end") and row[7] == START + 3 * MIN and row[8] == 11
    assert query(store, "SELECT waiting_at_end, gap_overlap FROM task") == [(0, 0)]
    assert query(store, "SELECT created_ms FROM task_xp_entry") == [(START + 3 * MIN,)]
    before = hashes(store)
    assert run_sweep(store, START + 11 * MIN) == 0
    assert hashes(store) == before
    assert award_total(store) == 11


def test_a_task_that_is_really_waiting_is_left_as_stored(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    store = stale_waiting_store(tmp_path, monkeypatch, needsInput=True)
    before = hashes(store)
    assert run_sweep(store, START + 10 * MIN) == 0
    assert hashes(store) == before
    assert only(store)[2:4] == ("not-credited", "waiting-at-end")


def test_a_stale_waiting_task_whose_evidence_is_gone_is_left_as_stored(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    store = stale_waiting_store(tmp_path, monkeypatch, waitingForInput=True)
    with store.write() as conn:
        conn.execute("DELETE FROM attempt")
    before = hashes(store)
    assert run_sweep(store, START + 10 * MIN) == 0
    assert hashes(store) == before


def test_a_stale_waiting_task_over_a_coverage_gap_is_left_as_stored(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    store = stale_waiting_store(tmp_path, monkeypatch, waitingForInput=True)
    with store.write() as conn:
        conn.execute("UPDATE coverage_interval SET state = 'gap', reason = 'disconnect'")
    before = hashes(store)
    assert run_sweep(store, START + 10 * MIN) == 0
    assert hashes(store) == before
    assert only(store)[2:4] == ("not-credited", "waiting-at-end")


def test_a_stale_waiting_task_is_not_judged_while_collection_is_paused(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    store = stale_waiting_store(tmp_path, monkeypatch, waitingForInput=True)
    set_paused(store, True, START + 4 * MIN)
    assert run_sweep(store, START + 10 * MIN) == 0
    assert only(store)[2:4] == ("not-credited", "waiting-at-end")
    set_paused(store, False, START + 11 * MIN)
    assert run_sweep(store, START + 12 * MIN) == 1
    assert only(store)[2:4] == ("credited", "clean-end")


def test_reclosing_changes_no_other_task_and_touches_no_migration(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    store = stale_waiting_store(tmp_path, monkeypatch, waitingForInput=True)
    run_worker(store, 0, 2, START + 4 * MIN, START + 5 * MIN)
    other = query(store, "SELECT * FROM task WHERE state = 'credited'")
    versions = query(store, "SELECT count(*) FROM schema_migrations")
    with store.write() as conn:
        assert reclose_waiting_at_end(conn, START + 10 * MIN) == 1
    assert query(store, "SELECT * FROM task WHERE task_id = ?", other[0][0]) == other
    assert query(store, "SELECT count(*) FROM schema_migrations") == versions


# ---- FP-69: a helper is a task from its first run --------------------------------------------


def test_fp69_a_helper_has_no_task_before_its_first_run_and_is_credited_at_its_first_pause(
    tmp_path: Path,
) -> None:
    """Crew first reports a helper chat idle, then running (FP-69-AC01, FP-69-AC02)."""
    store, _ = covered_store(tmp_path)
    beat(store, START)
    worker_row(store, 0, 1, START, running=False)
    beat(store, START + 1_000)
    assert (tasks(store), award_total(store)) == ([], 0)
    beat(store, START + 30_000)
    worker_row(store, 0, 1, START + 30_000, running=True)
    assert only(store)[2] == "open" and award_total(store) == 0
    beat(store, START + 1_200_000)
    worker_row(store, 0, 1, START + 1_200_000, running=False)
    found = only(store)
    assert (found[2], found[3], found[8]) == ("credited", "clean-end", 20)


def test_fp69_a_helper_that_never_runs_never_has_a_task(tmp_path: Path) -> None:
    store, _ = covered_store(tmp_path)
    for step in range(3):
        at = START + step * MIN
        beat(store, at)
        worker_row(store, 0, 1, at, running=False, lastActivityMs=at)
    run_sweep(store, START + 3 * MIN)
    assert (tasks(store), award_total(store)) == ([], 0)


def test_fp69_a_helper_credited_before_its_run_keeps_its_task_after_the_upgrade(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The task and award an older build wrote stay byte for byte (FP-69-AC03)."""
    start = task_module._CANDIDATES.index("  AND (a.kind = 'bot-turn' OR a.running = 1")
    end = task_module._CANDIDATES.index("  AND (t.task_id IS NULL OR t.running")
    older = task_module._CANDIDATES[:start] + task_module._CANDIDATES[end:]
    store, _ = covered_store(tmp_path)
    beat(store, START)
    with monkeypatch.context() as patch:
        patch.setattr(task_module, "_CANDIDATES", older)
        worker_row(store, 0, 1, START, running=False)
        run_sweep(store, START)
    assert only(store)[2] == "credited" and award_total(store) == 10
    before = hashes(store)
    run_sweep(store, START + MIN)
    store.close()
    store = open_store(tmp_path / "data")
    run_sweep(store, START + MIN)
    assert hashes(store) == before
    store.close()
