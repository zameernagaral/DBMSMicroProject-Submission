CREATE INDEX IF NOT EXISTS idx_admin_audit_actor
  ON admin_audit (actor_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_sections_media
  ON sections (media_id)
  WHERE media_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_roster_locks_locked_by
  ON roster_locks (locked_by)
  WHERE locked_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rtr_team
  ON roster_transfer_requests (team_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_rtr_player
  ON roster_transfer_requests (player_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_rtr_reviewer
  ON roster_transfer_requests (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

UPDATE roster_transfer_requests
SET deleted_at = now()
WHERE deleted_at IS NULL
  AND status = 'rejected'
  AND (
    note LIKE 'Roster E2E %'
    OR review_note IN ('Test cleanup', 'Stale E2E cleanup', 'E2E finally cleanup')
  );
