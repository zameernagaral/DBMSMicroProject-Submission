-- =============================================================
-- Read-only MySQL user for the Custom Query feature
-- Run this once as root/admin AFTER the database and schema exist.
-- =============================================================

-- 1. Recreate the dedicated account so prior grants cannot linger on reruns.
DROP USER IF EXISTS 'esports_readonly'@'localhost';
CREATE USER 'esports_readonly'@'localhost' IDENTIFIED BY 'RO_placeholder_change_me';

-- 2. Grant SELECT on the esports database only
GRANT SELECT ON esports_management.* TO 'esports_readonly'@'localhost';

-- 3. Apply privilege changes immediately.
FLUSH PRIVILEGES;

-- =============================================================
-- After running this:
--   1. Change the password in both this file and your .env
--      (READONLY_DB_PASSWORD=your-actual-password)
--   2. Never store the real password here — keep this file as
--      a reference with placeholder values only.
-- =============================================================
