CREATE TABLE boutique_products (
 id TEXT PRIMARY KEY, record TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE boutique_stock (
 product_id TEXT NOT NULL REFERENCES boutique_products(id), variant_index INTEGER NOT NULL,
 units INTEGER NOT NULL CHECK(units>=0), PRIMARY KEY(product_id,variant_index)
);
--> statement-breakpoint
CREATE TABLE boutique_holds (
 order_id TEXT NOT NULL REFERENCES orders(id), product_id TEXT NOT NULL, variant_index INTEGER NOT NULL,
 quantity INTEGER NOT NULL, PRIMARY KEY(order_id,product_id,variant_index)
);
--> statement-breakpoint
CREATE TRIGGER reserve_counted_catalogue AFTER INSERT ON order_items
WHEN (SELECT reserve_stock FROM orders WHERE id=NEW.order_id)=0
 AND EXISTS (SELECT 1 FROM boutique_stock WHERE product_id=NEW.product_id AND variant_index=NEW.variant_index)
BEGIN
 SELECT RAISE(ABORT,'inventory_unavailable') WHERE NOT EXISTS(
   SELECT 1 FROM boutique_stock WHERE product_id=NEW.product_id AND variant_index=NEW.variant_index AND units>=NEW.quantity);
 UPDATE boutique_stock SET units=units-NEW.quantity WHERE product_id=NEW.product_id AND variant_index=NEW.variant_index;
 INSERT INTO boutique_holds VALUES(NEW.order_id,NEW.product_id,NEW.variant_index,NEW.quantity);
 UPDATE boutique_products SET revision=revision+1 WHERE id=NEW.product_id;
END;
--> statement-breakpoint
CREATE TRIGGER release_counted_catalogue AFTER UPDATE OF status ON orders
WHEN OLD.reserve_stock=0 AND OLD.status IN ('creating','pending') AND NEW.status IN ('expired','cancelled')
BEGIN
 UPDATE boutique_stock SET units=units+(SELECT quantity FROM boutique_holds h WHERE h.order_id=NEW.id
  AND h.product_id=boutique_stock.product_id AND h.variant_index=boutique_stock.variant_index)
 WHERE (product_id,variant_index) IN (SELECT product_id,variant_index FROM boutique_holds WHERE order_id=NEW.id);
 UPDATE boutique_products SET revision=revision+1 WHERE id IN (SELECT product_id FROM boutique_holds WHERE order_id=NEW.id);
 DELETE FROM boutique_holds WHERE order_id=NEW.id;
END;
--> statement-breakpoint
CREATE TABLE boutique_offers (
 code TEXT PRIMARY KEY, minimum INTEGER NOT NULL, percent INTEGER NOT NULL, cap INTEGER NOT NULL, active INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE boutique_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE boutique_returns (
 order_id TEXT PRIMARY KEY REFERENCES orders(id), kind TEXT NOT NULL, reason TEXT NOT NULL, state TEXT NOT NULL,
 refund INTEGER NOT NULL DEFAULT 0, reference TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE boutique_role_plans (email TEXT PRIMARY KEY, role TEXT NOT NULL);
