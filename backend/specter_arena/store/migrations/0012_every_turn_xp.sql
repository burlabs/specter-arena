-- 0012 every finished bot turn earns XP (FP-34): `xp-policy-3`. A bot turn that ran under 60 s
-- is now a task like any other and earns a flat 3 XP; a worker, or a bot turn of 60 s or longer,
-- keeps the `xp-policy-2` formula min(30, 10 + run_ms / 120000). `task_xp_entry` is rebuilt only
-- because SQLite cannot change a CHECK in place: the policy column now allows `xp-policy-2` (every
-- existing award, copied unchanged with the same id, amount, task, bot and time) and `xp-policy-3`.
-- A trigger lets only `xp-policy-3` be written from here on, so history keeps its own version and
-- nothing is rewritten, re-priced or deleted. The `task` table is not changed.
--
-- A bot turn under 60 s earns a flat 3 XP, and a bot gets at most 6 short-turn tasks in any
-- rolling hour counted from each turn's start (the sweep stops a 7th before it has a task row; a
-- trigger here refuses a 7th award as a backstop). The new index serves that count.
--
-- The migration runner forbids PRAGMA, so the rebuild is: drop the one trigger of another table
-- that names the ledger (a RENAME re-parses every trigger), create the new table, copy, drop the
-- old table (its index and triggers go with it; DROP TABLE does not fire the append-only
-- triggers), rename, and recreate every index and trigger.
DROP TRIGGER task_credit;

CREATE TABLE task_xp_entry_new (
  entry_id       TEXT NOT NULL PRIMARY KEY CHECK (
    length(entry_id) = 28 AND entry_id GLOB 'txe_*' AND substr(entry_id, 5) NOT GLOB '*[^0-9a-f]*'
  ),
  task_id        TEXT NOT NULL UNIQUE REFERENCES task (task_id),
  binding_id     TEXT NOT NULL REFERENCES bot_binding (binding_id),
  amount         INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 30),
  policy_version TEXT NOT NULL CHECK (policy_version IN ('xp-policy-2', 'xp-policy-3')),
  created_ms     INTEGER NOT NULL CHECK (created_ms >= 0)
) STRICT;

INSERT INTO task_xp_entry_new (entry_id, task_id, binding_id, amount, policy_version, created_ms)
SELECT entry_id, task_id, binding_id, amount, policy_version, created_ms
FROM task_xp_entry ORDER BY created_ms, entry_id;

DROP TABLE task_xp_entry;
ALTER TABLE task_xp_entry_new RENAME TO task_xp_entry;

CREATE INDEX task_xp_entry_by_binding ON task_xp_entry (binding_id, created_ms, entry_id);

CREATE INDEX task_by_binding_kind_started ON task (binding_id, kind, started_ms);

CREATE TRIGGER task_credit BEFORE UPDATE ON task
WHEN NEW.state = 'credited' AND OLD.state <> 'credited' AND NOT EXISTS (
  SELECT 1 FROM task_xp_entry WHERE task_id = NEW.task_id AND binding_id = NEW.binding_id
)
BEGIN SELECT RAISE(ABORT, 'a task is credited only with its award'); END;

-- One award per task, to the task's own bot, for an ended open task, at the policy amount; never
-- changed or removed.
CREATE TRIGGER task_xp_entry_task BEFORE INSERT ON task_xp_entry
WHEN NOT EXISTS (
  SELECT 1 FROM task
  WHERE task_id = NEW.task_id AND binding_id = NEW.binding_id
    AND state = 'open' AND running = 0 AND ended_ms IS NOT NULL
)
BEGIN SELECT RAISE(ABORT, 'award needs an ended open task of the same bot'); END;

CREATE TRIGGER task_xp_entry_policy BEFORE INSERT ON task_xp_entry
WHEN NEW.policy_version <> 'xp-policy-3'
BEGIN SELECT RAISE(ABORT, 'a new award is written under xp-policy-3'); END;

CREATE TRIGGER task_xp_entry_amount BEFORE INSERT ON task_xp_entry
WHEN NEW.amount <> COALESCE((
  SELECT CASE
    WHEN kind = 'bot-turn' AND ended_ms - started_ms < 60000 THEN 3
    ELSE min(30, 10 + (ended_ms - started_ms) / 120000)
  END
  FROM task WHERE task_id = NEW.task_id
), -1)
BEGIN SELECT RAISE(ABORT, 'award is not the policy amount'); END;

CREATE TRIGGER task_xp_entry_short_cap BEFORE INSERT ON task_xp_entry
WHEN (
  SELECT kind = 'bot-turn' AND ended_ms - started_ms < 60000 FROM task WHERE task_id = NEW.task_id
) AND (
  SELECT count(*) FROM task t
  WHERE t.binding_id = NEW.binding_id AND t.kind = 'bot-turn' AND t.task_id <> NEW.task_id
    AND t.started_ms > (SELECT started_ms FROM task WHERE task_id = NEW.task_id) - 3600000
    AND t.started_ms <= (SELECT started_ms FROM task WHERE task_id = NEW.task_id)
    AND t.ended_ms - t.started_ms < 60000
    AND EXISTS (SELECT 1 FROM task_xp_entry x WHERE x.task_id = t.task_id)
) >= 6
BEGIN SELECT RAISE(ABORT, 'at most 6 short-turn awards per bot per hour'); END;

CREATE TRIGGER task_xp_entry_immutable BEFORE UPDATE ON task_xp_entry
BEGIN SELECT RAISE(ABORT, 'append-only'); END;

CREATE TRIGGER task_xp_entry_keep BEFORE DELETE ON task_xp_entry
BEGIN SELECT RAISE(ABORT, 'append-only'); END;
