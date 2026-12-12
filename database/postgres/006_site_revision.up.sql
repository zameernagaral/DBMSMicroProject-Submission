CREATE TABLE site_revision (id boolean PRIMARY KEY CHECK (id), revision bigint NOT NULL DEFAULT 1);
INSERT INTO site_revision(id) VALUES (true);
CREATE FUNCTION increment_site_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE site_revision SET revision=revision+1 WHERE id;
  RETURN NULL;
END;
$$;
CREATE TRIGGER site_settings_revision AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON site_settings
  FOR EACH STATEMENT EXECUTE FUNCTION increment_site_revision();
CREATE TRIGGER pages_revision AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON pages
  FOR EACH STATEMENT EXECUTE FUNCTION increment_site_revision();
CREATE TRIGGER sections_revision AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON sections
  FOR EACH STATEMENT EXECUTE FUNCTION increment_site_revision();
CREATE TRIGGER legal_revision AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON legal_documents
  FOR EACH STATEMENT EXECUTE FUNCTION increment_site_revision();
CREATE TRIGGER media_revision AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON media_assets
  FOR EACH STATEMENT EXECUTE FUNCTION increment_site_revision();
