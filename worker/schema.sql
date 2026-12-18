CREATE TABLE IF NOT EXISTS waitlist (
  email TEXT NOT NULL COLLATE NOCASE PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  consent_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified','invited','withdrawn')),
  invited_at TEXT
) WITHOUT ROWID;
