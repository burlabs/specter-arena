"""Migration 0013 (twelfth hero, vi): every 0012 row kept, rebuilt tables and triggers (FP-64)."""

import hashlib
import re
import sqlite3
from collections.abc import Sequence
from pathlib import Path

import pytest

from backend.specter_arena.store import (
    HERO_IDS,
    MigrationError,
    StoreStatus,
    choose_hero,
    latest_version,
    open_store,
)
from backend.specter_arena.store.migrate import (
    check_sequence,
    load_migrations,
    make_migration,
    migrate,
)

PACKAGED = load_migrations()
ALL = check_sequence(PACKAGED)
MIGRATION_0013 = PACKAGED[12]
BY = ("auto", "picked", "random")
HERO_TRIGGERS = {
    "hero_assignment": {
        "hero_assignment_sequence",
        "hero_assignment_ordinal",
        "hero_assignment_immutable",
        "hero_assignment_keep",
    },
    "avatar_revision": {
        "avatar_revision_sequence",
        "avatar_revision_immutable",
        "avatar_revision_keep",
    },
}
HERO_TABLES = ("hero_assignment", "avatar_revision")


def seeded_v12(path: Path, bindings: int) -> sqlite3.Connection:
    """Migrations 1..12 applied, `bindings` bindings over the eleven heroes, every provenance."""
    conn = sqlite3.connect(path, isolation_level=None)
    conn.execute("PRAGMA foreign_keys = ON")
    migrate(conn, ALL[:12])
    store_id = conn.execute("SELECT store_id FROM store_meta").fetchone()[0]
    for n in range(bindings):
        binding = f"bnd_{n:024x}"
        conn.execute(
            "INSERT INTO bot_binding (binding_id, installation_id, dm_key, member_id,"
            " memory_store, first_seen_ms) VALUES (?, ?, ?, ?, '', ?)",
            (binding, store_id, f"member-m{n}", f"m{n}", 1000 + n),
        )
        conn.execute(
            "INSERT INTO hero_assignment VALUES (?, ?, ?, ?, ?, ?)",
            (binding, n, HERO_IDS[n % 11], n // 11 + 1, 1000 + n, BY[n % 3]),
        )
    if bindings > 3:
        for revision, created in ((1, 5000), (2, 5001)):
            conn.execute(
                "INSERT INTO avatar_revision (binding_id, revision_no, asset_id, created_ms)"
                " VALUES (?, ?, NULL, ?)",
                (f"bnd_{3:024x}", revision, created),
            )
    return conn


def digest(conn: sqlite3.Connection, table: str) -> str:
    hashed = hashlib.sha256()
    for row in conn.execute(f"SELECT * FROM {table} ORDER BY 1, 2"):
        hashed.update(repr(tuple(row)).encode())
    return hashed.hexdigest()


def triggers(conn: sqlite3.Connection, table: str) -> set[str]:
    return {
        str(n)
        for (n,) in conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?", (table,)
        )
    }


def add_binding(conn: sqlite3.Connection, n: int) -> str:
    store_id = conn.execute("SELECT store_id FROM store_meta").fetchone()[0]
    binding = f"bnd_{n:024x}"
    conn.execute(
        "INSERT INTO bot_binding (binding_id, installation_id, dm_key, member_id,"
        " memory_store, first_seen_ms) VALUES (?, ?, ?, ?, '', 1)",
        (binding, store_id, f"member-m{n}", f"m{n}"),
    )
    return binding


def test_the_migration_is_the_thirteenth_and_is_named_hero_vi() -> None:
    assert latest_version() >= 13
    assert MIGRATION_0013.name == "hero_vi"
    assert MIGRATION_0013.version == 13


def test_every_row_is_copied_unchanged_including_assigned_by(tmp_path: Path) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 13)
    avatars = digest(conn, "avatar_revision")
    bindings = digest(conn, "bot_binding")
    old = [tuple(r) for r in conn.execute("SELECT * FROM hero_assignment ORDER BY assignment_no")]
    assert migrate(conn, ALL[:13]) == 13
    new = [tuple(r) for r in conn.execute("SELECT * FROM hero_assignment ORDER BY assignment_no")]
    assert new == old
    assert {row[5] for row in new} == {"auto", "picked", "random"}
    assert [(row[2], row[3]) for row in new][11:] == [("vell", 2), ("stitch", 2)]
    assert digest(conn, "avatar_revision") == avatars
    assert digest(conn, "bot_binding") == bindings
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    assert conn.execute("PRAGMA user_version").fetchone() == (13,)
    conn.close()


def test_all_triggers_are_back_and_asset_keep_is_unchanged(tmp_path: Path) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 2)
    before = conn.execute("SELECT sql FROM sqlite_master WHERE name = 'asset_keep'").fetchone()[0]
    migrate(conn, ALL[:13])
    for table, expected in HERO_TRIGGERS.items():
        assert triggers(conn, table) == expected
    after = conn.execute("SELECT sql FROM sqlite_master WHERE name = 'asset_keep'").fetchone()[0]
    assert " ".join(after.split()) == " ".join(before.split())
    assert "asset_keep" in triggers(conn, "asset")
    conn.close()


def test_the_rebuilt_avatar_table_still_references_the_hero_table(tmp_path: Path) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 4)
    last = conn.execute("SELECT max(revision_id) FROM avatar_revision").fetchone()[0]
    migrate(conn, ALL[:13])
    refs = {
        (str(r[2]), str(r[3]), str(r[4]))
        for r in conn.execute("PRAGMA foreign_key_list(avatar_revision)")
    }
    assert ("hero_assignment", "binding_id", "binding_id") in refs
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute(
            "INSERT INTO avatar_revision (binding_id, revision_no, asset_id, created_ms)"
            " VALUES ('bnd_ffffffffffffffffffffffff', 1, NULL, 1)"
        )
    conn.execute(
        "INSERT INTO avatar_revision (binding_id, revision_no, asset_id, created_ms)"
        f" VALUES ('bnd_{3:024x}', 3, NULL, 9)"
    )
    # AUTOINCREMENT carries on after the copied ids, so the next revision_id does not collide.
    assert conn.execute("SELECT max(revision_id) FROM avatar_revision").fetchone()[0] == last + 1
    with pytest.raises(sqlite3.DatabaseError, match="out of sequence"):
        conn.execute(
            "INSERT INTO avatar_revision (binding_id, revision_no, asset_id, created_ms)"
            f" VALUES ('bnd_{3:024x}', 9, NULL, 9)"
        )
    conn.close()


def test_the_rebuilt_table_accepts_vi_with_ordinals_one_then_two(tmp_path: Path) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 2)
    migrate(conn, ALL[:13])
    for step in range(2):
        binding = add_binding(conn, 20 + step)
        conn.execute(
            "INSERT INTO hero_assignment VALUES (?, ?, 'vi', ?, 1, 'picked')",
            (binding, 2 + step, step + 1),
        )
    rows = conn.execute("SELECT hero_id, ordinal FROM hero_assignment ORDER BY assignment_no")
    assert [tuple(r) for r in rows] == [("vell", 1), ("stitch", 1), ("vi", 1), ("vi", 2)]
    conn.close()


@pytest.mark.parametrize(
    ("hero", "ordinal", "number", "by"),
    [
        ("nova", 1, 2, "picked"),  # not one of the twelve
        ("vi", 2, 2, "picked"),  # the first holder of vi is ordinal 1
        ("stitch", 1, 5, "picked"),  # assignment number out of sequence
        ("stitch", 1, 2, "manual"),  # unknown provenance
        ("stitch", 0, 2, "picked"),
        ("vell", 1, 2, "picked"),  # vell already has ordinal 1
    ],
)
def test_the_rebuilt_table_rejects_rows_that_break_its_rules(
    tmp_path: Path, hero: str, ordinal: int, number: int, by: str
) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 2)
    migrate(conn, ALL[:13])
    binding = add_binding(conn, 9)
    with pytest.raises(sqlite3.DatabaseError):
        conn.execute(
            "INSERT INTO hero_assignment VALUES (?, ?, ?, ?, 1, ?)",
            (binding, number, hero, ordinal, by),
        )
    conn.close()


@pytest.mark.parametrize(
    "statement",
    [
        "UPDATE hero_assignment SET hero_id = 'vell'",
        "UPDATE hero_assignment SET assigned_by = 'random'",
        "DELETE FROM hero_assignment",
        "UPDATE avatar_revision SET asset_id = NULL",
        "DELETE FROM avatar_revision",
    ],
)
def test_the_rebuilt_tables_stay_append_only(tmp_path: Path, statement: str) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 5)
    migrate(conn, ALL[:13])
    with pytest.raises(sqlite3.DatabaseError, match="append-only"):
        conn.execute(statement)
    conn.close()


def test_an_empty_store_migrates(tmp_path: Path) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 0)
    migrate(conn, ALL[:13])
    add_binding(conn, 1)
    assert conn.execute("SELECT count(*) FROM hero_assignment").fetchone() == (0,)
    conn.close()


def test_a_failure_inside_the_migration_leaves_the_store_at_version_twelve(tmp_path: Path) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 3)
    broken = make_migration(13, "hero_vi", MIGRATION_0013.sql + "\nSELECT * FROM no_such_table;\n")
    before = digest(conn, "hero_assignment")
    with pytest.raises(MigrationError):
        migrate(conn, [*ALL[:12], broken])
    assert conn.execute("PRAGMA user_version").fetchone() == (12,)
    assert digest(conn, "hero_assignment") == before
    names = {str(n) for (n,) in conn.execute("SELECT name FROM sqlite_master")}
    assert "hero_assignment_new" not in names and "avatar_revision_new" not in names
    assert "asset_keep" in names
    conn.close()


def test_opening_a_twelve_store_backs_it_up_and_migrates_it(tmp_path: Path) -> None:
    data = tmp_path / "data"
    (data / "store").mkdir(parents=True)
    path = data / "store" / "specter-arena.db"
    conn = seeded_v12(path, 3)
    conn.close()
    opened = open_store(data)
    try:
        assert opened.status() == StoreStatus("ready", latest_version(), latest_version())
        with opened.read() as reader:
            assert reader.execute("SELECT count(*) FROM hero_assignment").fetchone() == (3,)
    finally:
        opened.close()
    backups = list((data / "store" / "backups").glob("pre-migrate-v12-to-v*.db"))
    assert len(backups) == 1
    old = sqlite3.connect(backups[0])
    try:
        assert old.execute("PRAGMA user_version").fetchone() == (12,)
        old.execute(
            "INSERT INTO bot_binding (binding_id, installation_id, dm_key, member_id,"
            " memory_store, first_seen_ms) SELECT 'bnd_" + "e" * 24 + "', installation_id,"
            " 'member-e', 'e', '', 1 FROM bot_binding LIMIT 1"
        )
        with pytest.raises(sqlite3.IntegrityError):
            old.execute(
                "INSERT INTO hero_assignment VALUES ('bnd_" + "e" * 24 + "', 3, 'vi', 1, 1, 'auto')"
            )
    finally:
        old.close()


def test_the_check_lists_the_twelve_ids_in_roster_order() -> None:
    sql = MIGRATION_0013.sql
    start = sql.index("hero_id IN (")
    ids = re.findall(r"'([a-z]+)'", sql[start : sql.index("ordinal ", start)])
    assert ids == list(HERO_IDS)
    assert len(ids) == 12 and ids[-1] == "vi"


def test_other_tables_are_not_touched(tmp_path: Path) -> None:
    conn = seeded_v12(tmp_path / "v12.db", 5)

    def counts() -> dict[str, int]:
        names = [
            str(n)
            for (n,) in conn.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
            )
        ]
        return {n: conn.execute(f'SELECT count(*) FROM "{n}"').fetchone()[0] for n in names}

    before = counts()
    migrate(conn, ALL[:13])
    after = counts()
    assert after.pop("schema_migrations") == before.pop("schema_migrations") + 1
    assert after == before
    assert set(HERO_TABLES) <= set(after)
    conn.close()


def test_the_first_random_pick_after_the_upgrade_is_vi(tmp_path: Path) -> None:
    data = tmp_path / "data"
    (data / "store").mkdir(parents=True)
    conn = seeded_v12(data / "store" / "specter-arena.db", 11)
    add_binding(conn, 40)
    conn.close()
    opened = open_store(data)
    try:
        seen: list[list[str]] = []

        def recorder(candidates: Sequence[str]) -> str:
            seen.append(list(candidates))
            return candidates[0]

        made = choose_hero(opened, f"bnd_{40:024x}", 0, None, 9_000, pick=recorder)
        assert seen == [["vi"]]
        assert (made.hero_id, made.ordinal) == ("vi", 1)
    finally:
        opened.close()


def test_the_sqlite_library_supports_the_rebuild() -> None:
    assert tuple(int(p) for p in sqlite3.sqlite_version.split(".")) >= (3, 26)
