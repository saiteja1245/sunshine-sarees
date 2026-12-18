CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE addresses (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  line1 TEXT NOT NULL,
  line2 TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL,
  region TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'IN'
);
--> statement-breakpoint
CREATE INDEX addresses_by_customer ON addresses(customer_id);
--> statement-breakpoint
CREATE TABLE inventory (
  product_id TEXT NOT NULL,
  variant_index INTEGER NOT NULL,
  title TEXT NOT NULL,
  variant_name TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL CHECK (amount > 0),
  stock INTEGER NOT NULL CHECK (stock >= 0),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  PRIMARY KEY(product_id, variant_index)
);
--> statement-breakpoint
CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  request_key TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('online','cod')),
  delivery_json TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  shipping INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('creating', 'pending', 'paid', 'cod_confirmed', 'expired', 'cancelled')),
  provider_link_id TEXT UNIQUE,
  provider_payment_id TEXT UNIQUE,
  payment_url TEXT,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(customer_id, request_key)
);
--> statement-breakpoint
CREATE INDEX orders_by_customer ON orders(customer_id, created_at DESC);
--> statement-breakpoint
CREATE TABLE order_items (
  order_id TEXT NOT NULL REFERENCES orders(id),
  product_id TEXT NOT NULL,
  variant_index INTEGER NOT NULL,
  title TEXT NOT NULL,
  variant_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  amount INTEGER NOT NULL CHECK (amount > 0),
  PRIMARY KEY(order_id, product_id, variant_index)
);
--> statement-breakpoint
CREATE TRIGGER reserve_inventory BEFORE INSERT ON order_items
BEGIN
  SELECT RAISE(ABORT, 'inventory_unavailable')
  WHERE NOT EXISTS (
    SELECT 1 FROM inventory
    WHERE product_id = NEW.product_id AND variant_index = NEW.variant_index
      AND enabled = 1 AND stock >= NEW.quantity AND amount = NEW.amount
  );
  UPDATE inventory SET stock = stock - NEW.quantity
    WHERE product_id = NEW.product_id AND variant_index = NEW.variant_index;
END;
--> statement-breakpoint
CREATE TRIGGER release_inventory AFTER UPDATE OF status ON orders
WHEN OLD.status IN ('creating','pending') AND NEW.status IN ('expired','cancelled')
BEGIN
  UPDATE inventory SET stock = stock + (
    SELECT quantity FROM order_items
    WHERE order_id = NEW.id AND product_id = inventory.product_id
      AND variant_index = inventory.variant_index
  )
  WHERE EXISTS (
    SELECT 1 FROM order_items
    WHERE order_id = NEW.id AND product_id = inventory.product_id
      AND variant_index = inventory.variant_index
  );
END;
--> statement-breakpoint
CREATE UNIQUE INDEX orders_one_active_customer ON orders(customer_id)
  WHERE status IN ('creating','pending');
--> statement-breakpoint
CREATE TABLE mobile_identities (
  phone TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE customer_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE verification_challenges (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK(channel IN ('phone','email')),
  target TEXT NOT NULL,
  user_id TEXT,
  provider_request TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX verification_expiration ON verification_challenges(expires_at);
--> statement-breakpoint
CREATE INDEX session_expiration ON customer_sessions(expires_at);
--> statement-breakpoint
CREATE TABLE verification_limits (
  key TEXT PRIMARY KEY,
  requests INTEGER NOT NULL,
  resets_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX verification_limit_expiration ON verification_limits(resets_at);
--> statement-breakpoint
CREATE TABLE confirmations (
  order_id TEXT NOT NULL REFERENCES orders(id),
  channel TEXT NOT NULL CHECK(channel IN ('sms','email')),
  state TEXT NOT NULL CHECK(state IN ('sending','sent','failed')),
  PRIMARY KEY(order_id,channel)
);
