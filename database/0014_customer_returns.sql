-- Staff-created cases have no customer submission. Their reason remains private.
ALTER TABLE boutique_returns ADD COLUMN customer_request TEXT;
--> statement-breakpoint
ALTER TABLE boutique_returns ADD COLUMN decision_note TEXT NOT NULL DEFAULT '';
