CREATE TABLE site_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  settings jsonb NOT NULL
);
CREATE TABLE legal_documents (
  slug text PRIMARY KEY,
  title text NOT NULL,
  body text NOT NULL,
  published boolean NOT NULL DEFAULT false
);
ALTER TABLE users ADD COLUMN consent_at timestamptz;
CREATE TABLE data_deletion_requests (
  user_id bigint PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  requested_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO site_settings(settings) VALUES ($site$
{
  "businessName":"Arena Control","wordmark":"ARENA/CTRL","businessAddress":null,
  "supportEmail":"zameerabdulkalam.cs25@bmsce.ac.in","description":"A DBMS college project.",
  "theme":{"--accent":"#9C3C22"},
  "publicNav":[{"label":"Tournament program","to":"/"}],
  "userNav":[{"label":"Overview","to":"/dashboard"},{"label":"Tournaments","to":"/tournaments"},{"label":"Matches","to":"/matches"},{"label":"Leaderboard","to":"/leaderboard"},{"label":"Workspace","links":[{"label":"Teams","to":"/teams"},{"label":"Players","to":"/players"},{"label":"Sponsors","to":"/sponsors"},{"label":"Query Lab","to":"/queries"}]}],
  "adminLinks":[{"label":"Admin overview","to":"/admin"},{"label":"Tournaments","to":"/admin/tournaments"},{"label":"Matches","to":"/admin/matches"},{"label":"Teams & players","to":"/admin/teams"},{"label":"Sponsors","to":"/admin/sponsors"}],
  "hero":{"eyebrow":"Esports / Tournament program","title":"From first seed to final score.","body":"Follow team rosters, match results and tournament standings in the Arena Control database.","action":"Open workspace","caption":"Seed progression","toggle":"Trace bracket"},
  "pricing":{"title":"Access & fees","body":"Free to use. There are no subscriptions, entry charges or account fees in this project."},
  "faqTitle":"Program notes",
  "faqs":[{"title":"What can I see as a viewer?","body":"Browse teams, match schedules and standings. Administrators enter fixtures and results."},{"title":"Where do the records come from?","body":"The college project starts with a seeded esports dataset. The workspace reads the current records from PostgreSQL."}],
  "footerLinks":[{"label":"Privacy","to":"/privacy"},{"label":"Terms","to":"/terms"},{"label":"Cookies","to":"/cookies"}]
}
$site$::jsonb);
INSERT INTO legal_documents(slug,title,body,published) VALUES
('privacy','Privacy','Arena Control stores your account email, username, password hash and signup consent time. These support sign-in and access to the college project. You can request deletion in Account settings. Contact the project using the email below for questions about your account.',true),
('terms','Terms of use','Use the workspace for coursework and exploration of the esports dataset. Keep account credentials private. Viewers can browse records and administrators manage competition data.',true),
('cookies','Cookies & local storage','This app uses browser storage for your sign-in and cookie preference. Optional tracking is off by default. No optional tracking services are currently installed. You can change your choice in the footer.',true);
