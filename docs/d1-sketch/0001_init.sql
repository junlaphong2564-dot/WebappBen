-- D1 / SQLite schema SKETCH only.
-- Status: NOT RUN, NOT IMPORTED into migrations/, NOT TESTED against Cloudflare D1.
-- See docs/D1-PLAN.md before using.

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  term TEXT NOT NULL,
  term_start TEXT NOT NULL,
  term_end TEXT NOT NULL,
  teach_table_url TEXT NOT NULL DEFAULT '',
  study_table_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT 'all',
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  attachment_url TEXT,
  attachment_name TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_announcements_order
  ON announcements (pinned DESC, date DESC, sort_order ASC, id DESC);

CREATE TABLE IF NOT EXISTS calendar_events (
  id INTEGER PRIMARY KEY,
  start_date TEXT NOT NULL,
  end_date TEXT,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'event',
  audience TEXT NOT NULL DEFAULT 'all',
  note TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_calendar_start
  ON calendar_events (start_date ASC, sort_order ASC, id ASC);

-- evalCalendar is intentionally not given a final table shape in this sketch.
-- The current snapshot has zero evalCalendar items; decide whether it shares
-- calendar_events (with a discriminator) or gets its own table in phase 2.

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  used_for TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT 'all',
  format TEXT NOT NULL DEFAULT '',
  drive_url TEXT NOT NULL DEFAULT '',
  updated TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  modified_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_documents_order
  ON documents (sort_order ASC, updated DESC, id DESC);

CREATE TABLE IF NOT EXISTS guides (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  -- JSON array of strings, e.g. ["ขั้นที่ 1", "ขั้นที่ 2"]; validate in application code.
  steps_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_guides_order
  ON guides (sort_order ASC, id ASC);

CREATE TABLE IF NOT EXISTS rules (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rules_order
  ON rules (sort_order ASC, id ASC);
