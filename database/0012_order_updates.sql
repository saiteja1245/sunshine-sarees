-- No backfill. Only new transitions should appear as new updates.
ALTER TABLE orders ADD COLUMN update_email INTEGER NOT NULL DEFAULT 0 CHECK(update_email IN (0,1));
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN update_sms INTEGER NOT NULL DEFAULT 0 CHECK(update_sms IN (0,1));
--> statement-breakpoint
CREATE TABLE order_updates (
  id INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '',
  refund INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  email TEXT NOT NULL DEFAULT 'pending',
  sms TEXT NOT NULL DEFAULT 'pending',
  UNIQUE(order_id,event)
);
--> statement-breakpoint
CREATE TRIGGER notify_confirmed AFTER INSERT ON order_confirmations
BEGIN
  INSERT OR IGNORE INTO order_updates(order_id,event)
    VALUES(NEW.order_id,CASE WHEN NEW.status='paid' THEN 'paid' ELSE 'confirmed' END);
END;
--> statement-breakpoint
CREATE TRIGGER notify_first_shipment AFTER INSERT ON shipments
BEGIN
  INSERT OR IGNORE INTO order_updates(order_id,event) VALUES(NEW.order_id,NEW.stage);
END;
--> statement-breakpoint
CREATE TRIGGER notify_shipment AFTER UPDATE OF stage ON shipments
WHEN OLD.stage <> NEW.stage
BEGIN
  INSERT OR IGNORE INTO order_updates(order_id,event) VALUES(NEW.order_id,NEW.stage);
END;
--> statement-breakpoint
CREATE TRIGGER notify_case AFTER INSERT ON boutique_returns
BEGIN
  INSERT OR IGNORE INTO order_updates(order_id,event,kind) VALUES(NEW.order_id,'requested',NEW.kind);
END;
--> statement-breakpoint
CREATE TRIGGER notify_resolution AFTER UPDATE OF state ON boutique_returns
WHEN NEW.state <> OLD.state
BEGIN
  INSERT OR IGNORE INTO order_updates(order_id,event,kind,refund)
    VALUES(NEW.order_id,lower(replace(NEW.state,' ','_')),NEW.kind,NEW.refund);
END;
