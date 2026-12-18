CREATE TABLE order_confirmations (
  order_id TEXT PRIMARY KEY NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  ordered_at TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT,
  mobile TEXT,
  address TEXT NOT NULL,
  ordered_items TEXT NOT NULL,
  total_rupees REAL NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('online', 'cod')),
  status TEXT NOT NULL CHECK (status IN ('paid', 'cod_confirmed'))
);
