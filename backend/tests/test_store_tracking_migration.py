"""Migration 0015 (FP-70 untrack bots): two new tables and a view, no existing table changed."""

import sqlite3
from pathlib import Path

from backend.specter_arena.store import BindingSeen, latest_version, open_store, start_run
from backend.specter_arena.store.location import db_path
from backend.specter_arena.store.migrate import check_sequence, load_migrations, migrate
from backend.specter_arena.store.tracking import tracking_list, untrack_bot

from .task_fakes import worker_row
from .work_fakes import RUN, T0, dm_key_of, query, send

ALL = check_sequence(load_migrations())


def schema(conn: sqlite3.Connection) -> dict[str, str]:
    return dict(conn.execute("SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL"))


def test_it_is_the_fifteenth_and_adds_only_its_own_objects(tmp_path: Path) -> None:
    assert latest_version() == 15 and ALL[14].name == "bot_tracking"
    conn = sqlite3.connect(tmp_path / "v14.db", isolation_level=None)
    assert migrate(conn, ALL[:14]) == 14
    before = schema(conn)
    assert migrate(conn, ALL) == 15
    after = schema(conn)
    assert {k: v for k, v in after.items() if k in before} == before
    assert set(after) - set(before) == {
        "bot_tracking",
        "bot_tracking_latest",
        "bot_tracking_alternates",
        "bot_tracking_immutable",
        "bot_tracking_keep",
        "bot_missing",
        "untracked_bot",
    }
    conn.close()


def test_a_version_14_store_upgrades_with_every_bot_tracked_and_a_backup(tmp_path: Path) -> None:
    data = tmp_path / "data"
    old = open_store(data, migrations=ALL[:14])
    start_run(old, run_id=RUN, now_ms=T0 - 1)
    send(old, BindingSeen(dm_key_of(0), T0))
    worker_row(old, 0, 1, T0 + 1, running=True)
    old.close()
    store = open_store(data)
    try:
        assert tracking_list(store) == ()
        [(bot,)] = query(store, "SELECT binding_id FROM bot_binding")
        assert untrack_bot(store, bot, T0 + 2) is True
    finally:
        store.close()
    assert list(db_path(data).parent.glob("**/pre-migrate-v14-to-v15-*.db"))
