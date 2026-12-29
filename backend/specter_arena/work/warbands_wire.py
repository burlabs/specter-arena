from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from ..store.warbands import MemberView, WarbandsResult

CONTRACT_VERSION = 1


def warband_member_wire(view: MemberView) -> dict[str, object]:
    """One `warband-member.v1`: opaque ids, a state and a time. No chat key, title, tool name or
    text (FP-69-AC08)."""
    return {
        "contractVersion": CONTRACT_VERSION,
        "memberId": view.member_id,
        "bindingId": view.binding_id,
        "state": view.state,
        "sinceMs": view.since_ms,
    }


def warbands_wire(result: WarbandsResult) -> dict[str, object]:
    """The `warbands.v1` body."""
    return {
        "contractVersion": CONTRACT_VERSION,
        "asOfMs": result.as_of_ms,
        "items": [warband_member_wire(view) for view in result.items],
        "truncated": result.truncated,
    }
