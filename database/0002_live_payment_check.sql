CREATE TABLE payment_checks (
  id TEXT PRIMARY KEY,
  access_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK(status IN ('creating','ready','paid','expired','cancelled','failed')),
  provider_link_id TEXT UNIQUE,
  payment_url TEXT,
  expires_at INTEGER NOT NULL
);
