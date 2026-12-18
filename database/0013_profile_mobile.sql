-- Profile edits are private to this customer. Only SMS verification creates a mobile identity.
ALTER TABLE customers ADD COLUMN pending_mobile TEXT;
--> statement-breakpoint
CREATE TRIGGER clear_pending_mobile AFTER INSERT ON mobile_identities
BEGIN
  UPDATE customers SET pending_mobile=NULL,updated_at=CURRENT_TIMESTAMP
  WHERE id=NEW.user_id AND pending_mobile IS NOT NULL;
END;
--> statement-breakpoint
CREATE TRIGGER retire_old_mobile_code AFTER UPDATE OF pending_mobile ON customers
WHEN OLD.pending_mobile IS NOT NULL AND OLD.pending_mobile IS NOT NEW.pending_mobile
BEGIN
  UPDATE verification_challenges SET used=1
  WHERE user_id=NEW.id AND channel='phone' AND target=OLD.pending_mobile AND history_session IS NULL AND used=0;
END;
