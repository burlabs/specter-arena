"""The roster against the wire contract and the migration's own hero list."""

import json
import re
from pathlib import Path
from typing import Any

import fastjsonschema
import pytest

from backend.specter_arena.specters.heroes import HEROES_PATH, display_name, load_heroes
from backend.specter_arena.store import HERO_IDS

from .contract_support import CONTRACTS_DIR, compile_schema, load_registry

REGISTRY = load_registry()
SPECTER_V4 = "urn:specter-arena:contract:specter:v4"
MIGRATION = (
    Path(__file__).resolve().parents[1] / "specter_arena/store/migrations/0007_hero_roster.sql"
)


def test_the_schema_enum_equals_the_roster_ids_in_order() -> None:
    schema = json.loads((CONTRACTS_DIR / "schemas/specter.v4.schema.json").read_text())
    assert schema["properties"]["heroId"]["enum"] == [hero.id for hero in load_heroes()]


def body_for(index: int, ordinal: int) -> dict[str, Any]:
    hero = load_heroes()[index]
    return {
        "contractVersion": 4,
        "bindingId": "bnd_0a1b2c3d4e5f60718293a4b5",
        "version": 0,
        "heroId": hero.id,
        "ordinal": ordinal,
        "displayName": display_name(hero, ordinal),
        "name": hero.name,
        "epithet": hero.epithet,
        "personality": hero.personality,
        "appearance": hero.appearance,
        "portrait": {
            "contractVersion": 1,
            "assetId": "ast_0123456789abcdef01234567",
            "mediaType": "image/png",
            "width": 256,
            "height": 256,
            "byteLength": 1000,
            "origin": "bundled",
            "label": "x",
            "dataBase64": None,
        },
        "avatarChosen": False,
        "assignedBy": "picked",
        "source": "roster",
        "createdAtMs": 1,
        "updatedAtMs": 1,
    }


def test_the_roster_text_validates_against_the_v4_schema() -> None:
    validate = compile_schema(SPECTER_V4, REGISTRY)
    for index in range(len(load_heroes())):
        validate(body_for(index, 1))
        validate(body_for(index, 2))


HEROES_V2 = "urn:specter-arena:contract:heroes:v2"


def test_the_heroes_schema_takes_its_ids_from_specter_v4_and_adds_no_closed_list() -> None:
    schema = json.loads((CONTRACTS_DIR / "schemas/heroes.v2.schema.json").read_text())
    item = schema["properties"]["items"]["items"]["properties"]
    assert item["heroId"] == {"$ref": f"{SPECTER_V4}#/properties/heroId"}
    assert "enum" not in json.dumps(schema)
    assert (
        schema["properties"]["items"]["minItems"],
        schema["properties"]["items"]["maxItems"],
    ) == (
        len(load_heroes()),
        len(load_heroes()),
    )


def test_the_heroes_text_limits_equal_the_specter_v4_limits() -> None:
    heroes = json.loads((CONTRACTS_DIR / "schemas/heroes.v2.schema.json").read_text())
    specter = json.loads((CONTRACTS_DIR / "schemas/specter.v4.schema.json").read_text())
    ours = heroes["properties"]["items"]["items"]["properties"]
    for field in ("name", "epithet", "personality"):
        assert ours[field] == specter["properties"][field], field


def test_the_roster_validates_as_heroes_v2_and_ten_or_eleven_items_fail() -> None:
    validate = compile_schema(HEROES_V2, REGISTRY)
    items = [
        {
            "heroId": h.id,
            "name": h.name,
            "epithet": h.epithet,
            "personality": h.personality,
            "assigned": False,
            "assignedCount": 0,
        }
        for h in load_heroes()
    ]
    validate({"contractVersion": 2, "items": items})
    for short in (items[:10], items[:11]):
        with pytest.raises(fastjsonschema.JsonSchemaValueException):
            validate({"contractVersion": 2, "items": short})


def test_the_sql_hero_list_equals_heroes_json() -> None:
    ids = [hero.id for hero in load_heroes()]
    sql = MIGRATION.read_text(encoding="utf-8")  # 0007 is history: the first eleven
    check = sql[sql.index("CASE assignment_no % 11") : sql.index("END", sql.index("CASE"))]
    assert re.findall(r"'([a-z]+)'", check) == ids[:11]
    assert list(HERO_IDS) == ids
    assert len(ids) == 12 and ids[-1] == "vi"


def test_retired_schema_enums_are_the_first_eleven_roster_ids() -> None:
    ids = [hero.id for hero in load_heroes()]
    for name in ("specter.v2", "specter.v3"):
        schema = json.loads((CONTRACTS_DIR / f"schemas/{name}.schema.json").read_text())
        assert schema["properties"]["heroId"]["enum"] == ids[:11], name


def test_the_roster_file_is_the_one_the_loader_reads() -> None:
    assert json.loads(HEROES_PATH.read_text())["heroes"][0]["id"] == "vell"
    assert re.fullmatch(r"[a-z]+", load_heroes()[0].id)
