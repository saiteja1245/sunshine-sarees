ALTER TABLE customer_sessions ADD COLUMN owner_login INTEGER NOT NULL DEFAULT 0 CHECK (owner_login IN (0,1));
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN coupon TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0 CHECK (discount>=0);
--> statement-breakpoint
CREATE TABLE shipments (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  stage TEXT NOT NULL CHECK (stage IN ('packed','shipped','out_for_delivery','delivered')),
  carrier TEXT NOT NULL DEFAULT '',
  tracking_number TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE product_reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','published','rejected')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(customer_id,product_id)
);
--> statement-breakpoint
CREATE INDEX product_review_visibility ON product_reviews(product_id,state,created_at DESC);
--> statement-breakpoint
CREATE INDEX reviews_in_queue ON product_reviews(state,created_at);
--> statement-breakpoint
CREATE TABLE stock_watches (
  customer_id TEXT NOT NULL REFERENCES customers(id),
  product_id TEXT NOT NULL,
  variant_index INTEGER NOT NULL,
  variant_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(customer_id,product_id,variant_index)
);
