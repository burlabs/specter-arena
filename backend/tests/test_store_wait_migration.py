"""Migration 0014 (FP-65 wait episodes): one new table and its fill marker, no existing table
changed (FP65-WL-01)."""

import sqlite3
from pathlib import Path

import pytest

from backend.specter_arena.store import BindingSeen, latest_version, open_store, start_run
from backend.specter_arena.store.location import db_path
from backend.specter_arena.store.migrate import check_sequence, load_migrations, migrate

from .task_fakes import worker_row
from .work_fakes import RUN, T0, dm_key_of, send

PACKAGED = load_migrations()
ALL = check_sequence(PACKAGED)
MIGRATION_0014 = PACKAGED[13]


def schema(conn: sqlite3.Connection) -> dict[str, str]:
    return {
        str(name): " ".join(str(sql).split())
        for name, sql in conn.execute(
            "SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name"
        )
    }


def v13(path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(path, isolation_level=None)
    conn.execute("PRAGMA foreign_keys = ON")
    assert migrate(conn, ALL[:13]) == 13
    return conn


def seed_binding(conn: sqlite3.Connection) -> str:
    store_id = conn.execute("SELECT store_id FROM store_meta").fetchone()[0]
    conn.execute(
        "INSERT INTO bot_binding (binding_id, installation_id, dm_key, member_id,"
        " memory_store, first_seen_ms) VALUES (?, ?, 'member-m0', 'm0', '', 1000)",
        ("bnd_" + "0" * 24, store_id),
    )
    return "bnd_" + "0" * 24


def test_the_migration_is_the_fourteenth_and_is_named_wait_episode() -> None:
    assert latest_version() == 14
    assert MIGRATION_0014.name == "wait_episode"
    assert MIGRATION_0014.version == 14


def test_fp65_wl01_it_adds_wait_episode_and_changes_no_existing_table(tmp_path: Path) -> None:
    conn = v13(tmp_path / "v13.db")
    before = schema(conn)
    assert migrate(conn, ALL) == 14
    after = schema(conn)
    assert {k: v for k, v in after.items() if k in before} == before
    assert set(after) - set(before) == {
        "wait_episode",
        "wait_fill",
        "wait_open_by_slot",
        "wait_by_period",
    }
    assert conn.execute("PRAGMA user_version").fetchone() == (14,)
    conn.close()


def test_an_empty_store_owes_no_fill_and_one_with_observations_does(tmp_path: Path) -> None:
    empty = v13(tmp_path / "empty.db")
    migrate(empty, ALL)
    assert empty.execute("SELECT count(*) FROM wait_fill").fetchone() == (0,)
    empty.close()
    data = tmp_path / "data"
    old = open_store(data, migrations=ALL[:13])
    start_run(old, run_id=RUN, now_ms=T0 - 1)
    send(old, BindingSeen(dm_key_of(0), T0))
    worker_row(old, 0, 1, T0 + 1, running=True, pendingApproval=True)
    old.close()
    conn = sqlite3.connect(db_path(data), isolation_level=None)
    assert migrate(conn, ALL) == 14
    assert conn.execute("SELECT count(*) FROM wait_fill").fetchone() == (1,)
    assert conn.execute("SELECT count(*) FROM wait_episode").fetchone() == (0,)
    conn.close()


def test_one_open_wait_per_bot_and_chat_and_the_checks_hold(tmp_path: Path) -> None:
    conn = v13(tmp_path / "v13.db")
    migrate(conn, ALL)
    binding = seed_binding(conn)
    insert = (
        "INSERT INTO wait_episode VALUES (?, ?, 'chat-1-2', 'helper', 'approval-pending',"
        " 10, ?, ?, ?)"
    )
    conn.execute(insert, ("wai_" + "a" * 24, binding, 1, None, None))
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute(insert, ("wai_" + "b" * 24, binding, 2, None, None))
    conn.execute(insert, ("wai_" + "c" * 24, binding, 3, 20, 4))
    for bad in (
        ("wai_short", binding, 5, None, None),
        ("wai_" + "d" * 24, binding, 5, 20, None),
        ("wai_" + "e" * 24, binding, 5, 20, 5),
        ("wai_" + "f" * 24, "bnd_" + "9" * 24, 5, None, None),
    ):
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(insert, bad)
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO wait_fill (id) VALUES (2)")
    conn.close()


def test_the_migration_holds_no_transaction_or_pragma_statement() -> None:
    upper = MIGRATION_0014.sql.upper()
    for word in ("BEGIN", "COMMIT", "PRAGMA"):
        assert word not in upper
