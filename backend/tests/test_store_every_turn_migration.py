"""Migration 0012 (every finished turn earns XP, FP-34): the award ledger is rebuilt for
`xp-policy-3` with every `xp-policy-2` award kept as it was, and the triggers come back."""

import hashlib
import sqlite3
from pathlib import Path

import pytest

from backend.specter_arena.store import latest_version, open_store
from backend.specter_arena.store.migrate import check_sequence, load_migrations, migrate
from backend.specter_arena.store.tasks import get_task

PACKAGED = load_migrations()
ALL = check_sequence(PACKAGED)
MIGRATION_0012 = PACKAGED[11]
LEDGER_TRIGGERS = {
    "task_xp_entry_task",
    "task_xp_entry_policy",
    "task_xp_entry_short_cap",
    "task_xp_entry_amount",
    "task_xp_entry_immutable",
    "task_xp_entry_keep",
}
BINDING = "bnd_" + "0" * 24
T0 = 1_800_000_000_000


def task_id(number: int) -> str:
    return f"tsk_{number:024x}"


def entry_id(number: int) -> str:
    return f"txe_{number:024x}"


def add_task(
    conn: sqlite3.Connection, number: int, kind: str, run_ms: int, *, award: int | None
) -> None:
    """An ended task of `run_ms` for the one binding; with `award` it is credited under 0010's
    `xp-policy-2`, the way the 0011 sweep wrote it."""
    started = T0 + number * 10_000_000
    conn.execute(
        "INSERT INTO task (task_id, attempt_id, binding_id, kind, started_ms, ended_ms, running,"
        " end_signal, state, created_ms, updated_ms) VALUES (?, ?, ?, ?, ?, ?, 0, 'row-idle',"
        " 'open', ?, ?)",
        (
            task_id(number),
            f"att_{number:024x}",
            BINDING,
            kind,
            started,
            started + run_ms,
            started + run_ms,
            started + run_ms,
        ),
    )
    if award is None:
        return
    conn.execute(
        "INSERT INTO task_xp_entry VALUES (?, ?, ?, ?, 'xp-policy-2', ?)",
        (entry_id(number), task_id(number), BINDING, award, started + run_ms),
    )
    conn.execute(
        "UPDATE task SET state = 'credited', close_reason = 'clean-end', closed_ms = ended_ms,"
        " waiting_at_end = 0, gap_overlap = 0 WHERE task_id = ?",
        (task_id(number),),
    )


def seeded_v11(path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(path, isolation_level=None)
    conn.execute("PRAGMA foreign_keys = ON")
    migrate(conn, ALL[:11])
    store_id = conn.execute("SELECT store_id FROM store_meta").fetchone()[0]
    conn.execute(
        "INSERT INTO bot_binding (binding_id, installation_id, dm_key, member_id, memory_store,"
        " first_seen_ms) VALUES (?, ?, 'member-m', 'm', '', 1)",
        (BINDING, store_id),
    )
    add_task(conn, 1, "worker", 30_000, award=10)
    add_task(conn, 2, "bot-turn", 6 * 60_000, award=13)
    add_task(conn, 3, "bot-turn", 90_000, award=None)
    return conn


def ledger_digest(conn: sqlite3.Connection) -> str:
    hashed = hashlib.sha256()
    for row in conn.execute("SELECT * FROM task_xp_entry ORDER BY entry_id"):
        hashed.update(repr(tuple(row)).encode())
    return hashed.hexdigest()


def triggers(conn: sqlite3.Connection, table: str) -> set[str]:
    return {
        str(n)
        for (n,) in conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?", (table,)
        )
    }


def test_the_migration_is_the_twelfth_and_is_named_every_turn_xp() -> None:
    assert latest_version() >= 12
    assert (MIGRATION_0012.version, MIGRATION_0012.name) == (12, "every_turn_xp")


def test_every_existing_award_is_copied_unchanged_under_its_own_policy(tmp_path: Path) -> None:
    conn = seeded_v11(tmp_path / "v11.db")
    before = ledger_digest(conn)
    rows = conn.execute("SELECT * FROM task_xp_entry ORDER BY entry_id").fetchall()
    assert [r[4] for r in rows] == ["xp-policy-2", "xp-policy-2"]
    assert migrate(conn, ALL[:12]) == 12
    assert ledger_digest(conn) == before
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    assert conn.execute("PRAGMA user_version").fetchone() == (12,)
    conn.close()


def test_the_ledger_triggers_and_the_credit_guard_are_back(tmp_path: Path) -> None:
    conn = seeded_v11(tmp_path / "v11.db")
    migrate(conn, ALL[:12])
    assert triggers(conn, "task_xp_entry") == LEDGER_TRIGGERS
    assert "task_credit" in triggers(conn, "task")
    index = conn.execute(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'task_xp_entry_by_binding'"
    ).fetchone()
    assert index is not None
    with pytest.raises(sqlite3.IntegrityError, match="only with its award"):
        conn.execute(
            "UPDATE task SET state = 'credited', close_reason = 'clean-end', closed_ms = ended_ms"
            " WHERE task_id = ?",
            (task_id(3),),
        )
    conn.close()


def test_history_stays_append_only(tmp_path: Path) -> None:
    conn = seeded_v11(tmp_path / "v11.db")
    migrate(conn, ALL[:12])
    with pytest.raises(sqlite3.IntegrityError, match="append-only"):
        conn.execute("UPDATE task_xp_entry SET amount = 1 WHERE entry_id = ?", (entry_id(1),))
    with pytest.raises(sqlite3.IntegrityError, match="append-only"):
        conn.execute("DELETE FROM task_xp_entry WHERE entry_id = ?", (entry_id(1),))
    with pytest.raises(sqlite3.IntegrityError, match="final|illegal"):
        conn.execute("UPDATE task SET state = 'open' WHERE task_id = ?", (task_id(1),))
    conn.close()


def insert_award(conn: sqlite3.Connection, number: int, amount: int, policy: str) -> None:
    conn.execute(
        "INSERT INTO task_xp_entry VALUES (?, ?, ?, ?, ?, 1)",
        (entry_id(number + 100), task_id(number), BINDING, amount, policy),
    )


def test_new_awards_are_written_only_under_policy_three_at_the_policy_amount(
    tmp_path: Path,
) -> None:
    conn = seeded_v11(tmp_path / "v11.db")
    migrate(conn, ALL[:12])
    add_task(conn, 4, "bot-turn", 5_000, award=None)
    add_task(conn, 5, "bot-turn", 59_999, award=None)
    add_task(conn, 6, "bot-turn", 60_000, award=None)
    add_task(conn, 7, "worker", 5_000, award=None)
    with pytest.raises(sqlite3.IntegrityError, match="xp-policy-3"):
        insert_award(conn, 4, 3, "xp-policy-2")
    with pytest.raises(sqlite3.IntegrityError, match="xp-policy-3"):
        insert_award(conn, 4, 3, "xp-policy-1")
    for number, wrong in ((4, 10), (5, 4), (6, 3), (7, 3)):
        with pytest.raises(sqlite3.IntegrityError, match="policy amount"):
            insert_award(conn, number, wrong, "xp-policy-3")
    for number, right in ((4, 3), (5, 3), (6, 10), (7, 10)):
        insert_award(conn, number, right, "xp-policy-3")
    assert conn.execute("SELECT count(*) FROM task_xp_entry").fetchone() == (6,)
    conn.close()


def test_a_task_credited_under_policy_two_reads_policy_two_and_a_new_one_policy_three(
    tmp_path: Path,
) -> None:
    data = tmp_path / "data"
    old = open_store(data, migrations=PACKAGED[:11])
    with old.write() as conn:
        store_id = conn.execute("SELECT store_id FROM store_meta").fetchone()[0]
        conn.execute(
            "INSERT INTO bot_binding (binding_id, installation_id, dm_key, member_id,"
            " memory_store, first_seen_ms) VALUES (?, ?, 'member-m', 'm', '', 1)",
            (BINDING, store_id),
        )
        add_task(conn, 1, "worker", 30_000, award=10)
    old.close()
    store = open_store(data)
    try:
        with store.write() as conn:
            add_task(conn, 2, "bot-turn", 5_000, award=None)
            insert_award(conn, 2, 3, "xp-policy-3")
            conn.execute(
                "UPDATE task SET state = 'credited', close_reason = 'clean-end',"
                " closed_ms = ended_ms WHERE task_id = ?",
                (task_id(2),),
            )
        as_of = T0 + 100_000_000
        history = get_task(store, task_id(1), as_of_ms=as_of)
        fresh = get_task(store, task_id(2), as_of_ms=as_of)
        assert (history.xp_credited, history.policy_version) == (10, "xp-policy-2")
        assert (fresh.xp_credited, fresh.policy_version) == (3, "xp-policy-3")
    finally:
        store.close()
