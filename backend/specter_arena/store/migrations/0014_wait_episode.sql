-- 0014 wait episodes (FP-65): one row per time a chat waited on its person for a tool approval or
-- a question. `binding_id` is the Bot that owns the chat or started the helper; `slot_key` is the
-- Crew chat key. A wait is open while `ended_ms` is null; one open wait per Bot and chat. No
-- existing table changes. The rows are a projection of stored observations: `rebuild_projection`
-- clears and refolds them, and `wait_fill` holds one row while the first fill after this
-- migration is still owed (only when observations already exist).
CREATE TABLE wait_episode (
  wait_id     TEXT PRIMARY KEY CHECK (length(wait_id) = 28 AND wait_id GLOB 'wai_*'),
  binding_id  TEXT NOT NULL REFERENCES bot_binding (binding_id),
  slot_key    TEXT NOT NULL CHECK (length(slot_key) BETWEEN 1 AND 256),
  source      TEXT NOT NULL CHECK (source IN ('bot', 'helper')),
  reason      TEXT NOT NULL CHECK (reason IN ('approval-pending', 'question-pending')),
  started_ms  INTEGER NOT NULL CHECK (started_ms >= 0),
  started_seq INTEGER NOT NULL CHECK (started_seq >= 1),
  ended_ms    INTEGER CHECK (ended_ms IS NULL OR ended_ms >= 0),
  ended_seq   INTEGER CHECK (ended_seq IS NULL OR ended_seq > started_seq),
  CHECK ((ended_ms IS NULL) = (ended_seq IS NULL))
) STRICT;
CREATE UNIQUE INDEX wait_open_by_slot ON wait_episode (binding_id, slot_key) WHERE ended_ms IS NULL;
CREATE INDEX wait_by_period ON wait_episode (ended_ms, started_ms);
CREATE TABLE wait_fill (id INTEGER PRIMARY KEY CHECK (id = 1)) STRICT;
INSERT INTO wait_fill (id) SELECT 1 WHERE EXISTS (SELECT 1 FROM observation);
