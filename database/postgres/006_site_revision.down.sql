DROP TRIGGER site_settings_revision ON site_settings;
DROP TRIGGER pages_revision ON pages;
DROP TRIGGER sections_revision ON sections;
DROP TRIGGER legal_revision ON legal_documents;
DROP TRIGGER media_revision ON media_assets;
DROP FUNCTION increment_site_revision();
DROP TABLE site_revision;
