ALTER TABLE automation_logs DROP COLUMN action;
DROP TRIGGER discard_open_deletion_requests ON users;
DROP FUNCTION discard_open_deletion_requests();
