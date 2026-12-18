CREATE TABLE studio_requests (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, product_id TEXT NOT NULL,
  kind TEXT NOT NULL, phone TEXT NOT NULL, choices TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX studio_by_customer ON studio_requests(customer_id,created);
--> statement-breakpoint
CREATE UNIQUE INDEX studio_pending ON studio_requests(customer_id,product_id,kind) WHERE state='pending';
--> statement-breakpoint
CREATE TABLE studio_lists (
  id TEXT PRIMARY KEY, creator TEXT NOT NULL, products TEXT NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX studio_creator ON studio_lists(creator,expires);
--> statement-breakpoint
CREATE TABLE studio_votes (
  list_id TEXT NOT NULL REFERENCES studio_lists(id) ON DELETE CASCADE, voter TEXT NOT NULL, product_id TEXT NOT NULL,
  PRIMARY KEY(list_id,voter)
);
--> statement-breakpoint
CREATE TABLE studio_films (product_id TEXT PRIMARY KEY, location TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL);
