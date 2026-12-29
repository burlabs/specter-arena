-- 0015 untrack bots (FP-70): the owner's choice to stop or resume following a bot, and which bots
-- Crew's own list has left out. No existing table changes and nothing is deleted.
--
-- `bot_tracking` is append-only and its newest row per bot is the current state; a bot with no row
-- is tracked. `after_seq` is the newest observation at the change; later ones have a higher `seq`,
-- so a rebuild knows which rows came after it, even after a purge. The trigger keeps the states alternating, so a bot is never untracked twice.
-- `bot_missing` is a working copy: a row exists while every trusted list since `first_ms` left the
-- bot out, and it goes when a trusted list has the bot again. It never untracks anything.
CREATE TABLE bot_tracking (
  tracking_id INTEGER PRIMARY KEY AUTOINCREMENT,
  binding_id  TEXT NOT NULL REFERENCES bot_binding (binding_id),
  state       TEXT NOT NULL CHECK (state IN ('untracked', 'tracked')),
  since_ms    INTEGER NOT NULL CHECK (since_ms >= 0),
  after_seq   INTEGER NOT NULL CHECK (after_seq >= 0)
) STRICT;

CREATE INDEX bot_tracking_latest ON bot_tracking (binding_id, tracking_id);

CREATE TRIGGER bot_tracking_alternates BEFORE INSERT ON bot_tracking
WHEN NEW.state = COALESCE((
  SELECT state FROM bot_tracking WHERE binding_id = NEW.binding_id
  ORDER BY tracking_id DESC LIMIT 1
), 'tracked')
BEGIN SELECT RAISE(ABORT, 'tracking state did not change'); END;

CREATE TRIGGER bot_tracking_immutable BEFORE UPDATE ON bot_tracking
BEGIN SELECT RAISE(ABORT, 'append-only'); END;

CREATE TRIGGER bot_tracking_keep BEFORE DELETE ON bot_tracking
BEGIN SELECT RAISE(ABORT, 'append-only'); END;

CREATE TABLE bot_missing (
  binding_id TEXT NOT NULL PRIMARY KEY REFERENCES bot_binding (binding_id),
  first_ms   INTEGER NOT NULL CHECK (first_ms >= 0),
  last_ms    INTEGER NOT NULL CHECK (last_ms >= first_ms)
) STRICT;

CREATE VIEW untracked_bot AS
SELECT t.binding_id, t.since_ms FROM bot_tracking t
WHERE t.state = 'untracked' AND t.tracking_id = (
  SELECT max(n.tracking_id) FROM bot_tracking n WHERE n.binding_id = t.binding_id
);
