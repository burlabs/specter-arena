"""FP-34 load: with every finished bot turn a task, the task table grows faster. These tests keep
the 20,000-row reads and the first sweep over 20,000 retained attempts inside their budgets, and
print the numbers (`FP34-TIMING`) for the PR."""

import time
from pathlib import Path

from backend.specter_arena.store import Store
from backend.specter_arena.store.recap import RECAP_TASK_CAP, recap_tasks
from backend.specter_arena.store.tasks import run_sweep, task_page

from .task_fakes import MIN, T0, covered_store
from .work_fakes import query

ROWS = 20_000
# Three of four tasks are short turns, so short turns start 3.4 times an hour, under the cap.
STEP_MS = 800_000
HOUR = 60 * MIN


def best_ms(call: object, repeat: int = 5) -> float:
    assert callable(call)
    timings = []
    for _ in range(repeat):
        began = time.perf_counter()
        call()
        timings.append((time.perf_counter() - began) * 1000)
    return min(timings)


def insert_mixed_credited_tasks(store: Store, binding_id: str, count: int) -> None:
    """`count` credited tasks: three of every four a 5 s bot turn (3 XP), one a worker (10 XP)."""
    tasks = []
    awards = []
    for i in range(count):
        short_turn = i % 4 != 0
        started = T0 + MIN + i * STEP_MS
        ended = started + (5_000 if short_turn else 30_000)
        kind = "bot-turn" if short_turn else "worker"
        tasks.append(
            (f"tsk_{i:024x}", f"att_{i:024x}", binding_id, kind, started, ended, ended, ended)
        )
        awards.append(
            (f"txe_{i:024x}", f"tsk_{i:024x}", binding_id, 3 if short_turn else 10, ended)
        )
    with store.write() as conn:
        conn.executemany(
            "INSERT INTO task (task_id, attempt_id, binding_id, kind, started_ms, ended_ms,"
            " running, end_signal, state, created_ms, updated_ms)"
            " VALUES (?, ?, ?, ?, ?, ?, 0, 'row-idle', 'open', ?, ?)",
            tasks,
        )
        conn.executemany(
            "INSERT INTO task_xp_entry (entry_id, task_id, binding_id, amount, policy_version,"
            " created_ms) VALUES (?, ?, ?, ?, 'xp-policy-3', ?)",
            awards,
        )
        conn.execute(
            "UPDATE task SET state = 'credited', close_reason = 'clean-end', closed_ms = ended_ms,"
            " waiting_at_end = 0, gap_overlap = 0"
        )


def test_a_recap_and_the_arena_reads_stay_fast_over_twenty_thousand_mixed_tasks(
    tmp_path: Path,
) -> None:
    store, bots = covered_store(tmp_path, bots=1)
    insert_mixed_credited_tasks(store, bots[0], ROWS)
    window = (T0, T0 + 200 * 24 * HOUR)
    as_of = window[1]

    def read_recap() -> None:
        got = recap_tasks(store, *window, as_of)
        assert len(got.tasks) == RECAP_TASK_CAP and got.truncated and got.omitted == ROWS - 1000

    def read_credited(exclude: bool) -> None:
        page = task_page(
            store,
            state="credited",
            binding_id=None,
            cursor=None,
            limit=25,
            as_of_ms=as_of,
            exclude_short_turns=exclude,
        )
        assert len(page.items) == 25
        assert exclude == all(not (v.kind == "bot-turn" and v.run_ms < 60_000) for v in page.items)

    recap_ms = best_ms(read_recap)
    all_ms = best_ms(lambda: read_credited(False))
    kept_ms = best_ms(lambda: read_credited(True))
    print(
        f"FP34-TIMING rows={ROWS} recap_best_ms={recap_ms:.1f}"
        f" credited_page_best_ms={all_ms:.1f} credited_page_exclude_short_best_ms={kept_ms:.1f}"
    )
    assert recap_ms < 150
    assert all_ms < 100 and kept_ms < 100
    store.close()


def test_a_flood_of_twenty_thousand_short_turns_makes_six_tasks_and_stays_fast(
    tmp_path: Path,
) -> None:
    store, bots = covered_store(tmp_path, bots=1)
    dm_key = str(query(store, "SELECT dm_key FROM bot_binding")[0][0])
    rows = [
        (
            f"att_{i:024x}",
            bots[0],
            dm_key,
            T0 + MIN + i * 100,
            i + 1,
            T0 + MIN + i * 100 + 50,
            i + 1,
        )
        for i in range(ROWS)
    ]
    with store.write() as conn:
        conn.executemany(
            "INSERT INTO attempt (attempt_id, binding_id, kind, slot_key, started_ms, started_seq,"
            " ended_ms, ended_seq, end_signal, running)"
            " VALUES (?, ?, 'bot-turn', ?, ?, ?, ?, ?, 'row-idle', 0)",
            rows,
        )
    now = T0 + 2 * HOUR
    began = time.perf_counter()
    touched = run_sweep(store, now)
    first_ms = (time.perf_counter() - began) * 1000
    began = time.perf_counter()
    again = run_sweep(store, now)
    second_ms = (time.perf_counter() - began) * 1000
    print(
        f"FP34-TIMING flood rows={ROWS} first_ms={first_ms:.0f} touched={touched}"
        f" second_ms={second_ms:.1f} touched_again={again}"
    )
    assert touched == 6 and again == 0
    assert query(store, "SELECT count(*) FROM task") == [(6,)]
    assert first_ms < 3000 and second_ms < 1500
    store.close()
