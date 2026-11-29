from __future__ import annotations

APPROVAL_PENDING = "approval-pending"
QUESTION_PENDING = "question-pending"


def owed_answer_reason(
    *, running: bool | None, pending_approval: bool | None, needs_input: bool | None
) -> str | None:
    """`approval-pending` or `question-pending` when Crew says the person owes the bot an answer,
    else None. The one reading of the two flags that mean it, shared by `condition_rules_v2` and
    the task close-out so the two cannot drift.

    A pending approval needs a turn in flight, so it counts only on a row that says `running`; on
    any other row it is a stale reading. A question card outlives the turn that asked it, so
    `needsInput` counts on any row. `waitingForInput` and `hasOptions` are never read: Crew sets
    the first on any bot whose last row is an assistant reply
    (`kiro_crew/dashboard/slot_projection.py:415-421`) and the second on any reply that ends in
    options.
    """
    if pending_approval is True and running is True:
        return APPROVAL_PENDING
    if needs_input is True:
        return QUESTION_PENDING
    return None
