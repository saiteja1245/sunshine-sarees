ALTER TABLE verification_challenges ADD COLUMN history_session TEXT;
--> statement-breakpoint
CREATE TABLE account_history_links (
  id TEXT PRIMARY KEY,
  viewer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK(channel IN ('email','phone')),
  order_ids TEXT NOT NULL,
  address_ids TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(viewer_id<>source_id),
  UNIQUE(viewer_id,source_id)
);
--> statement-breakpoint
CREATE INDEX history_by_source ON account_history_links(source_id);
