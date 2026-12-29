"""FP-69 T3: `GET /api/warbands` and `warbands.v1` / `warband-member.v1` (FP69-CI-01;
FP-69-AC08). The route is signed, read-only and takes no parameter."""

from __future__ import annotations

import secrets
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from starlette.applications import Starlette
from starlette.testclient import TestClient

from backend.specter_arena.proxy_auth import MAX_SKEW_SECONDS
from backend.specter_arena.store import Store
from backend.specter_arena.store.dmkey import build_dm_key
from backend.specter_arena.work.service import WorkService
from backend.specter_arena.work_routes import work_routes

from .contract_support import compile_schema, load_registry
from .specter_fakes import FakeClock
from .task_fakes import MIN, T0, beat, covered_store, worker_row, worker_slot
from .work_api_fakes import SIGNING_VALUE, Api, signed
from .work_fakes import dm_key_of, query

REGISTRY = load_registry()
NOW = T0 + 10 * MIN
PATH = "/api/warbands"
Rig = tuple[Store, list[str], Api]


def check(body: Any) -> None:
    compile_schema("urn:specter-arena:contract:warbands:v1", REGISTRY)(body)
    member = compile_schema("urn:specter-arena:contract:warband-member:v1", REGISTRY)
    for each in body["items"]:
        member(each)


@pytest.fixture(autouse=True)
def gateway_value(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("KIROCREW_PROXY_SECRET", SIGNING_VALUE)


@pytest.fixture
def rig(tmp_path: Path) -> Iterator[Rig]:
    store, bots = covered_store(tmp_path)
    app = Starlette(routes=work_routes())
    app.state.work = WorkService(store, clock=FakeClock(NOW))
    try:
        with TestClient(app) as client:
            yield store, bots, Api(client)
    finally:
        store.close()


def seed(store: Store) -> None:
    beat(store, NOW - MIN)
    worker_row(store, 0, 1, NOW - MIN, running=True)
    worker_row(store, 0, 2, NOW - MIN, running=True, pendingApproval=True)
    worker_row(store, 0, 3, NOW - MIN, running=False)
    beat(store, NOW)


def test_a_signed_call_lists_the_members_and_matches_the_contract(rig: Rig) -> None:
    store, bots, api = rig
    seed(store)
    response = api.get(PATH)
    assert response.status_code == 200
    body = response.json()
    check(body)
    assert (body["asOfMs"], body["truncated"]) == (NOW, False)
    assert [(i["bindingId"], i["state"], i["sinceMs"]) for i in body["items"]] == [
        (bots[0], "working", None),
        (bots[0], "waiting", NOW - MIN),
        (bots[0], "resting", NOW - MIN),
    ]


def test_a_store_with_no_helper_answers_an_empty_list(rig: Rig) -> None:
    body = rig[2].get(PATH).json()
    check(body)
    assert body["items"] == []


def test_fp69_ac08_only_the_allowed_fields_and_no_chat_key(rig: Rig) -> None:
    store, _, api = rig
    seed(store)
    response = api.get(PATH)
    assert set(response.json()) == {"contractVersion", "asOfMs", "items", "truncated"}
    for item in response.json()["items"]:
        assert set(item) == {"contractVersion", "memberId", "bindingId", "state", "sinceMs"}
    for key in (worker_slot(1), worker_slot(2), worker_slot(3), build_dm_key(dm_key_of(0))):
        assert key not in response.text


def test_a_call_without_a_good_fresh_signature_is_refused(rig: Rig) -> None:
    store, _, api = rig
    seed(store)
    used = secrets.token_hex(16)
    good = signed("GET", PATH, nonce=used)
    assert api.client.get(PATH, headers=good).status_code == 200
    refused = {
        "unsigned": {},
        "another secret": signed("GET", PATH, signing="not-the-gateway"),
        "expired": signed("GET", PATH, age_s=MAX_SKEW_SECONDS + 5),
        "another route": signed("GET", "/api/waits"),
        "replayed": good,
        "headers present only": {"X-KiroCrew-Proxy-V2": "1:x", "X-KiroCrew-Proxy-Nonce": used},
    }
    for name, headers in refused.items():
        response = api.client.get(PATH, headers=headers)
        assert response.status_code == 401, name
        assert response.json() == {"contractVersion": 1, "error": "unauthorized"}, name


def test_the_route_answers_get_only_and_writes_nothing(
    rig: Rig, monkeypatch: pytest.MonkeyPatch
) -> None:
    store, _, api = rig
    seed(store)
    before = query(store, "SELECT * FROM attempt ORDER BY attempt_id")

    def no_write() -> None:
        raise AssertionError("a warbands read must not open a write transaction")

    monkeypatch.setattr(store, "write", no_write)
    assert api.get(PATH).status_code == 200
    assert api.post(PATH).status_code == 405
    monkeypatch.undo()
    assert query(store, "SELECT * FROM attempt ORDER BY attempt_id") == before


def test_without_a_store_the_route_answers_store_not_ready() -> None:
    app = Starlette(routes=work_routes())
    app.state.work = None
    with TestClient(app) as client:
        response = Api(client).get(PATH)
    assert (response.status_code, response.json()["error"]) == (503, "store_not_ready")
