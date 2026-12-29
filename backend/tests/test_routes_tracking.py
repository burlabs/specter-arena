"""FP-70 T2: `GET /api/tracking` and the untrack and track routes (FP70-CI-02; FP-70-AC13)."""

from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from starlette.applications import Starlette
from starlette.testclient import TestClient

from backend.app import app as full_app
from backend.specter_arena.store import RosterPoll, RosterRowIn, Store
from backend.specter_arena.store.tracking import MAX_TRACKING, TrackingRow
from backend.specter_arena.tracking_routes import MAX_ITEMS, tracking_routes, tracking_wire

from .contract_support import compile_schema, load_registry
from .task_fakes import T0, covered_store
from .work_api_fakes import SIGNING_VALUE, Api, signed
from .work_fakes import query, send, table_hash

REGISTRY = load_registry()
UNKNOWN = "bnd_" + "9" * 24


def check(body: Any) -> None:
    compile_schema("urn:specter-arena:contract:tracking:v1", REGISTRY)(body)


@pytest.fixture(autouse=True)
def gateway_value(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("KIROCREW_PROXY_SECRET", SIGNING_VALUE)


@pytest.fixture
def rig(tmp_path: Path) -> Iterator[tuple[Store, list[str], Api, Starlette]]:
    store, bots = covered_store(tmp_path)
    app = Starlette(routes=tracking_routes())
    app.state.store_runtime = SimpleNamespace(probe_on=False, store=store)
    try:
        with TestClient(app) as client:
            yield store, bots, Api(client), app
    finally:
        store.close()


def test_untrack_and_track_again_answer_the_list(rig: Any) -> None:
    store, bots, api, _ = rig
    name = "<b>Atlas</b>"
    send(store, RosterPoll(True, T0, (RosterRowIn("memory-bot0", name, None, None, None),)))
    first = api.get("/api/tracking")
    check(first.json())
    assert first.json()["items"] == []
    done = api.post(f"/api/roster/{bots[0]}/untrack")
    assert done.status_code == 200
    check(done.json())
    [item] = done.json()["items"]
    assert (item["bindingId"], item["displayName"], item["tracked"]) == (bots[0], name, False)
    assert item["goneFromCrew"] is False
    assert done.headers["content-type"] == "application/json"
    assert done.headers["x-content-type-options"] == "nosniff"
    again = api.post(f"/api/roster/{bots[0]}/untrack").json()
    assert again["items"] == done.json()["items"]
    assert api.post(f"/api/roster/{bots[0]}/track").json()["items"] == []


def test_the_list_is_cut_at_the_cap_and_says_so() -> None:
    assert MAX_ITEMS == MAX_TRACKING
    rows = [TrackingRow(f"bnd_{n:024x}", "Atlas", False, T0, False) for n in range(MAX_ITEMS + 1)]
    cut = tracking_wire(rows, T0)
    check(cut)
    assert (len(cut["items"]), cut["truncated"]) == (MAX_ITEMS, True)  # type: ignore[arg-type]
    whole = tracking_wire(rows[:MAX_ITEMS], T0)
    check(whole)
    assert whole["truncated"] is False


def test_the_body_never_names_the_bot(rig: Any) -> None:
    _, bots, api, _ = rig
    body = api.post(f"/api/roster/{bots[0]}/untrack", {"bindingId": bots[1]}).json()
    assert [i["bindingId"] for i in body["items"]] == [bots[0]]


@pytest.mark.parametrize("change", ["untrack", "track"])
def test_fp70_ac13_every_refused_request_changes_nothing(rig: Any, change: str) -> None:
    store, bots, api, _ = rig
    if change == "track":
        api.post(f"/api/roster/{bots[0]}/untrack")
    tables = ("bot_tracking", "observation", "bot_binding", "attempt")
    before = [table_hash(store, name) for name in tables]
    target = f"/api/roster/{bots[0]}/{change}"
    raw = json.dumps({}).encode()
    good = signed("POST", target, raw)
    refused: dict[str, dict[str, str]] = {
        "unsigned": {},
        "only a header": {"X-KiroCrew-Proxy-V2": "1", "X-KiroCrew-Proxy-Nonce": "a" * 32},
        "wrong key": signed("POST", target, raw, signing="another-value"),
        "expired": signed("POST", target, raw, age_s=120),
        "signed for another bot": signed("POST", f"/api/roster/{bots[1]}/{change}", raw),
        "signed for another method": signed("GET", target, raw),
        "signed for another body": signed("POST", target, b"[]"),
    }
    for why, headers in refused.items():
        answer = api.client.post(target, content=raw, headers=headers)
        assert (answer.status_code, answer.json()["error"]) == (401, "unauthorized"), why
    bodies = set()
    for bad in (UNKNOWN, "nope", "bnd_" + "Z" * 24, "x" * 200):
        answer = api.post(f"/api/roster/{bad}/{change}")
        assert answer.status_code == 404
        bodies.add(answer.text)
    assert len(bodies) == 1, "unknown and malformed ids answer alike"
    assert [table_hash(store, name) for name in tables] == before
    assert api.client.post(target, content=raw, headers=good).status_code == 200
    assert [table_hash(store, name) for name in tables] != before
    assert api.client.post(target, content=raw, headers=good).status_code == 401, "replayed"


def test_reading_needs_a_signature_and_changes_nothing(rig: Any) -> None:
    store, bots, api, _ = rig
    assert api.call("GET", "/api/tracking", sign=False).status_code == 401
    assert api.call("GET", f"/api/roster/{bots[0]}/untrack").status_code == 405
    assert query(store, "SELECT count(*) FROM bot_tracking") == [(0,)]


def test_no_store_and_a_closed_store_are_named_errors(rig: Any) -> None:
    store, bots, api, app = rig
    app.state.store_runtime = SimpleNamespace(probe_on=False, store=None)
    assert api.get("/api/tracking").json()["error"] == "store_not_ready"
    app.state.store_runtime = SimpleNamespace(probe_on=False, store=store)
    store.close()
    answer = api.post(f"/api/roster/{bots[0]}/untrack")
    assert (answer.status_code, answer.json()["error"]) == (503, "store_unavailable")


def test_every_route_of_the_app_but_health_refuses_an_unsigned_request() -> None:
    """A new route puts the whole listener in scope: only `/health` answers without a signature,
    and it says nothing but that the process is up."""
    client = TestClient(full_app)
    answered = []
    paths = set()
    for route in full_app.routes:
        path = str(getattr(route, "path", ""))
        paths.add(path)
        for method in sorted((getattr(route, "methods", None) or set()) - {"HEAD"}):
            target = path.replace("{", "").replace("}", "")
            answer = client.request(method, target, headers={"content-length": "0"})
            if answer.status_code != 401:
                answered.append(path)
    assert answered == ["/health"]
    assert {
        "/api/tracking",
        "/api/roster/{binding_id}/untrack",
        "/api/roster/{binding_id}/track",
    } <= paths
