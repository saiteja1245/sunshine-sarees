-- Only a short-lived request fingerprint, a pseudonymous visitor key and time.
CREATE TABLE studio_try_on_usage (
  request_key TEXT PRIMARY KEY,
  visitor TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX studio_try_on_usage_time ON studio_try_on_usage(created_at);
