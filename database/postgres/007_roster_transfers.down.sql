UPDATE site_settings
SET settings = jsonb_set(
  settings #- '{headings,/rosters}',
  '{userNav}',
  (
    SELECT jsonb_agg(
      CASE
        WHEN elem->>'label' = 'Workspace' AND jsonb_typeof(elem->'links') = 'array'
        THEN jsonb_set(
          elem,
          '{links}',
          COALESCE(
            (SELECT jsonb_agg(l) FROM jsonb_array_elements(elem->'links') l WHERE l->>'to' <> '/rosters'),
            '[]'::jsonb
          )
        )
        ELSE elem
      END
    )
    FROM jsonb_array_elements(settings->'userNav') AS elem
  )
)
WHERE id;

DELETE FROM automations
WHERE trigger IN ('roster.requested', 'roster.resolved', 'roster.lock_changed');

ALTER TABLE automations DROP CONSTRAINT IF EXISTS automations_trigger_check;
ALTER TABLE automations ADD CONSTRAINT automations_trigger_check
  CHECK (trigger IN ('manual', 'cron', 'content.saved', 'privacy.fulfilled'));

DROP POLICY IF EXISTS rtr_owner_update ON roster_transfer_requests;
DROP POLICY IF EXISTS rtr_owner_insert ON roster_transfer_requests;
DROP POLICY IF EXISTS rtr_owner_select ON roster_transfer_requests;
DROP POLICY IF EXISTS rtr_admin_all ON roster_transfer_requests;

DROP TABLE IF EXISTS roster_transfer_requests;
DROP TABLE IF EXISTS roster_locks;
