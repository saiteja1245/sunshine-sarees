ALTER TABLE orders ADD COLUMN reserve_stock INTEGER NOT NULL DEFAULT 1 CHECK (reserve_stock IN (0, 1));
--> statement-breakpoint
DROP TRIGGER reserve_inventory;
--> statement-breakpoint
CREATE TRIGGER reserve_inventory BEFORE INSERT ON order_items
WHEN (SELECT reserve_stock FROM orders WHERE id = NEW.order_id) = 1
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
DROP TRIGGER release_inventory;
--> statement-breakpoint
CREATE TRIGGER release_inventory AFTER UPDATE OF status ON orders
WHEN OLD.reserve_stock = 1 AND OLD.status IN ('creating','pending') AND NEW.status IN ('expired','cancelled')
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
