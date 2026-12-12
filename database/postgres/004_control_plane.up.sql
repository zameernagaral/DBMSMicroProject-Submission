CREATE TABLE admin_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id bigint REFERENCES users ON DELETE SET NULL,
  operation text NOT NULL,
  target text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE pages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z][a-z0-9-]*$'),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  published boolean NOT NULL DEFAULT false
);
INSERT INTO pages(slug,title,published) VALUES ('home','Arena Control',true);
CREATE TABLE media_assets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  alt text NOT NULL,
  mime text NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp')),
  bytes bytea NOT NULL CHECK (octet_length(bytes) <= 524288)
);
CREATE TABLE sections (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  page_id bigint NOT NULL REFERENCES pages ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0,
  visible boolean NOT NULL DEFAULT true,
  cta_label text,
  cta_path text,
  media_id bigint REFERENCES media_assets ON DELETE SET NULL
);
CREATE INDEX sections_page_order ON sections(page_id,position,id);
ALTER TABLE data_deletion_requests DROP CONSTRAINT data_deletion_requests_user_id_fkey;
ALTER TABLE data_deletion_requests ADD COLUMN status text NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending','approved','fulfilled'));
ALTER TABLE data_deletion_requests ADD COLUMN fulfilled_at timestamptz;
CREATE TABLE automations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  trigger text NOT NULL DEFAULT 'manual' CHECK (trigger IN ('manual','cron','content.saved','privacy.fulfilled')),
  condition text NOT NULL DEFAULT '',
  action text NOT NULL DEFAULT 'record' CHECK (action IN ('record','webhook','email')),
  enabled boolean NOT NULL DEFAULT false,
  interval_minutes integer NOT NULL DEFAULT 60 CHECK (interval_minutes BETWEEN 1 AND 10080),
  next_run_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE automation_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  automation_id bigint REFERENCES automations ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('recorded','pending','sent','failed','skipped')),
  event text NOT NULL,
  detail text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX automation_logs_automation_id ON automation_logs(automation_id,id DESC);
CREATE TABLE automation_unsubscribes(email text PRIMARY KEY);
