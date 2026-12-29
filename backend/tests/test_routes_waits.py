"""FP-65 T3: `GET /api/waits` and `waits.v1` / `wait-item.v1` (FP65-CI-01; FP-65-AC06,
FP-65-AC07). The route is signed and read-only; no parameters means open waits, `fromMs` and
`toMs` a period; a bad period is `bad_period`. The chat key appears in `wait-item.v1` only."""

from __future__ import annotations

import logging
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from starlette.applications import Starlette
from starlette.testclient import TestClient

from backend.app import app as full_app
from backend.specter_arena.store import Store
from backend.specter_arena.store.dmkey import build_dm_key
from backend.specter_arena.store.waits import MAX_WAITS
from backend.specter_arena.work.service import PERIOD_MAX_MS, WorkService
from backend.specter_arena.work_routes import work_routes

from .contract_support import compile_schema, load_registry
from .specter_fakes import FakeClock
from .task_fakes import MIN, T0, beat, covered_store, worker_row, worker_slot
from .wait_replay import own_row
from .work_api_fakes import SIGNING_VALUE, Api
from .work_fakes import dm_key_of, query

REGISTRY = load_registry()
NOW = T0 + 10 * MIN
WAIT_ITEM_KEYS = {
    "contractVersion",
    "waitId",
    "bindingId",
    "source",
    "reasonCode",
    "startedMs",
    "endedMs",
    "gapOverlap",
    "chatKey",
}
# Text a wait must never carry (FP-65-AC06): tool names, commands, questions, titles, messages.
SEEDED_TEXT = ("rm -rf", "shell_exec", "Which option?", "Secret plan", "hello there")


def check(body: Any) -> None:
    compile_schema("urn:specter-arena:contract:waits:v1", REGISTRY)(body)
    item = compile_schema("urn:specter-arena:contract:wait-item:v1", REGISTRY)
    for each in body["items"]:
        item(each)


@pytest.fixture(autouse=True)
def gateway_value(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("KIROCREW_PROXY_SECRET", SIGNING_VALUE)


@pytest.fixture
def rig(tmp_path: Path) -> Iterator[tuple[Store, list[str], Api, FakeClock]]:
    store, bots = covered_store(tmp_path)
    clock = FakeClock(NOW)
    app = Starlette(routes=work_routes())
    app.state.work = WorkService(store, clock=clock)
    try:
        with TestClient(app) as client:
            yield store, bots, Api(client), clock
    finally:
        store.close()


def seed_waits(store: Store) -> None:
    """A helper approval and an own-chat question, both open at NOW. A row that tries to carry
    text (a tool name, a command, a question, a title, a message) is quarantined by the store's
    row shape check and never stored, so it opens nothing."""
    noise = {
        "toolName": SEEDED_TEXT[1],
        "command": SEEDED_TEXT[0],
        "question": SEEDED_TEXT[2],
        "title": SEEDED_TEXT[3],
        "lastMessage": SEEDED_TEXT[4],
    }
    beat(store, NOW - 2 * MIN)
    worker_row(store, 1, 9, NOW - 2 * MIN, running=True, pendingApproval=True, **noise)
    worker_row(store, 1, 4, NOW - 2 * MIN, running=True, pendingApproval=True)
    own_row(store, 0, NOW - MIN, running=True, needsInput=True)
    beat(store, NOW)


def test_fp65_ci01_open_waits_match_the_contract_longest_first(
    rig: tuple[Store, list[str], Api, FakeClock],
) -> None:
    store, bots, api, _ = rig
    seed_waits(store)
    response = api.get("/api/waits")
    assert response.status_code == 200
    body = response.json()
    check(body)
    assert body["asOfMs"] == NOW and body["truncated"] is False and body["unknownCount"] == 0
    got = [(i["bindingId"], i["source"], i["reasonCode"], i["startedMs"]) for i in body["items"]]
    assert got == [
        (bots[1], "helper", "approval-pending", NOW - 2 * MIN),
        (bots[0], "bot", "question-pending", NOW - MIN),
    ]
    assert body["items"][0]["chatKey"] == worker_slot(4)
    assert body["items"][1]["chatKey"] == build_dm_key(dm_key_of(0))


def test_fp65_ac06_an_item_has_exactly_the_contract_keys_and_no_text(
    rig: tuple[Store, list[str], Api, FakeClock],
) -> None:
    store, _, api, _ = rig
    seed_waits(store)
    response = api.get("/api/waits")
    for item in response.json()["items"]:
        assert set(item) == WAIT_ITEM_KEYS
    assert set(response.json()) == {
        "contractVersion",
        "asOfMs",
        "items",
        "truncated",
        "unknownCount",
    }
    for text in SEEDED_TEXT:
        assert text not in response.text
    stored = query(store, "SELECT payload FROM observation")
    assert not any(text in str(row[0]) for row in stored for text in SEEDED_TEXT)
    assert worker_slot(9) not in response.text


def test_a_period_lists_ended_and_open_waits(
    rig: tuple[Store, list[str], Api, FakeClock],
) -> None:
    store, _, api, _ = rig
    beat(store, T0 + MIN)
    worker_row(store, 0, 1, T0 + MIN, running=True, pendingApproval=True)
    worker_row(store, 0, 1, T0 + 2 * MIN, running=False)
    seed_waits(store)
    body = api.get(f"/api/waits?fromMs={T0}&toMs={NOW + 5 * MIN}").json()
    check(body)
    assert [i["endedMs"] for i in body["items"]] == [T0 + 2 * MIN, None, None]
    # The open read leaves the ended wait out.
    assert len(api.get("/api/waits").json()["items"]) == 2


@pytest.mark.parametrize(
    "query_text",
    [
        f"fromMs={T0}",
        f"toMs={T0}",
        f"fromMs={T0}&toMs={T0}",
        f"fromMs={T0 + MIN}&toMs={T0}",
        f"fromMs={T0}&toMs={T0 + PERIOD_MAX_MS + 1}",
        "fromMs=abc&toMs=1",
        f"fromMs=-1&toMs={T0}",
        f"fromMs={NOW + MIN}&toMs={NOW + 2 * MIN}",
    ],
    ids=["from-only", "to-only", "empty", "reversed", "too-long", "text", "negative", "future"],
)
def test_a_bad_period_is_bad_period(
    rig: tuple[Store, list[str], Api, FakeClock], query_text: str
) -> None:
    _, _, api, _ = rig
    response = api.get(f"/api/waits?{query_text}")
    assert response.status_code == 400
    assert response.json() == {"contractVersion": 1, "error": "bad_period"}


def test_an_unsigned_call_is_refused(rig: tuple[Store, list[str], Api, FakeClock]) -> None:
    store, _, api, _ = rig
    seed_waits(store)
    response = api.call("GET", "/api/waits", sign=False)
    assert response.status_code in (401, 403)
    assert worker_slot(4) not in response.text


def test_the_read_writes_nothing(
    rig: tuple[Store, list[str], Api, FakeClock], monkeypatch: pytest.MonkeyPatch
) -> None:
    store, _, api, _ = rig
    seed_waits(store)
    before = query(store, "SELECT * FROM wait_episode ORDER BY wait_id")

    def no_write() -> None:
        raise AssertionError("a waits read must not open a write transaction")

    monkeypatch.setattr(store, "write", no_write)
    assert api.get("/api/waits").status_code == 200
    assert api.get(f"/api/waits?fromMs={T0}&toMs={NOW}").status_code == 200
    monkeypatch.undo()
    assert query(store, "SELECT * FROM wait_episode ORDER BY wait_id") == before


def test_a_full_store_answers_two_hundred_and_truncated(
    rig: tuple[Store, list[str], Api, FakeClock],
) -> None:
    store, _, api, clock = rig
    beat(store, NOW - MIN)
    for n in range(MAX_WAITS + 1):
        worker_row(store, n % 2, n + 1, NOW - MIN + n, running=True, needsInput=True)
    clock.now = NOW - MIN + MAX_WAITS + 1
    beat(store, clock.now)
    body = api.get("/api/waits").json()
    check(body)
    assert len(body["items"]) == MAX_WAITS and body["truncated"] is True


def test_without_a_store_the_route_answers_store_not_ready(tmp_path: Path) -> None:
    app = Starlette(routes=work_routes())
    app.state.work = None
    with TestClient(app) as client:
        response = Api(client).get("/api/waits")
    assert response.status_code == 503
    assert response.json()["error"] == "store_not_ready"


class _Runtime:
    probe_on = False

    def __init__(self, opened: Store) -> None:
        self.store = opened


def test_fp65_ac07_no_other_route_body_or_log_line_carries_a_chat_key(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    store, bots = covered_store(tmp_path)
    seed_waits(store)
    keys = (worker_slot(4), build_dm_key(dm_key_of(0)), build_dm_key(dm_key_of(1)))
    saved = (full_app.state.store_runtime, full_app.state.work)
    full_app.state.store_runtime = _Runtime(store)
    full_app.state.work = WorkService(store, clock=FakeClock(NOW))
    others = (
        "/api/roster",
        "/api/roster?view=signals",
        f"/api/roster/{bots[1]}/attempts",
        f"/api/roster/{bots[0]}/attempts",
        "/api/tasks",
        f"/api/recap?fromMs={T0}&toMs={NOW}",
        "/api/xp",
        "/api/xp?view=tasks",
        "/api/work",
        "/api/work?view=list",
        f"/api/roster/{bots[0]}/xp",
    )
    caplog.set_level(logging.DEBUG)
    try:
        client = TestClient(full_app)
        api = Api(client)
        waits = api.get("/api/waits")
        assert waits.status_code == 200 and keys[0] in waits.text and keys[1] in waits.text
        for target in others:
            response = api.get(target)
            assert response.status_code < 500, target
            for key in keys:
                assert key not in response.text, (target, key)
    finally:
        full_app.state.store_runtime, full_app.state.work = saved
        store.close()
    for record in caplog.records:
        for key in keys:
            assert key not in record.getMessage()
