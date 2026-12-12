CREATE FUNCTION discard_open_deletion_requests() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM data_deletion_requests WHERE user_id=OLD.user_id AND status <> 'fulfilled';
  RETURN OLD;
END;
$$;
CREATE TRIGGER discard_open_deletion_requests AFTER DELETE ON users
  FOR EACH ROW EXECUTE FUNCTION discard_open_deletion_requests();
ALTER TABLE automation_logs ADD COLUMN action text NOT NULL DEFAULT 'record';
UPDATE automation_logs l SET action=a.action FROM automations a WHERE a.id=l.automation_id;
