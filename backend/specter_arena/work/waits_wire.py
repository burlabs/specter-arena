from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from ..store.waits import WaitsResult, WaitView

CONTRACT_VERSION = 1


def wait_item_wire(view: WaitView) -> dict[str, object]:
    """One `wait-item.v1`. The only body that carries a Crew chat key (FP-65-AC07); it names no
    tool, command, question, title or text (FP-65-AC06)."""
    return {
        "contractVersion": CONTRACT_VERSION,
        "waitId": view.wait_id,
        "bindingId": view.binding_id,
        "source": view.source,
        "reasonCode": view.reason,
        "startedMs": view.started_ms,
        "endedMs": view.ended_ms,
        "gapOverlap": view.gap_overlap,
        "chatKey": view.slot_key,
    }


def waits_wire(result: WaitsResult) -> dict[str, object]:
    """The `waits.v1` body."""
    return {
        "contractVersion": CONTRACT_VERSION,
        "asOfMs": result.as_of_ms,
        "items": [wait_item_wire(view) for view in result.items],
        "truncated": result.truncated,
        "unknownCount": result.unknown_count,
    }
