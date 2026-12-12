DROP TABLE automation_unsubscribes, automation_logs, automations, sections, media_assets, pages, admin_audit;
ALTER TABLE data_deletion_requests DROP COLUMN status, DROP COLUMN fulfilled_at;
DELETE FROM data_deletion_requests r WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.user_id=r.user_id);
ALTER TABLE data_deletion_requests ADD CONSTRAINT data_deletion_requests_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users ON DELETE CASCADE;
