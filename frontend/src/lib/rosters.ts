import { get, post, put } from "./api";

export type RosterTournament = {
  tournament_id: number;
  name: string;
  game_name: string;
  start_date: string;
  end_date: string;
  status: string;
  locked: boolean;
  lock_reason: string;
  locked_at: string | null;
};

export type RosterMember = {
  team_member_id: number;
  team_id: number;
  player_id: number;
  gamer_tag: string;
  country: string;
  role: string;
  join_date: string;
};

export type RosterTeam = {
  team_id: number;
  name: string;
  game_name: string;
  region: string;
  active_count: number;
  active_members: RosterMember[];
};

export type RosterPlayer = {
  player_id: number;
  gamer_tag: string;
  country: string;
};

export type TransferStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled";

export type TransferRequest = {
  request_id: number;
  tournament_id: number;
  tournament_name: string;
  team_id: number;
  team_name: string;
  player_id: number;
  gamer_tag: string;
  requested_by: number;
  requester_username: string;
  action: "add" | "remove";
  proposed_role: string;
  note: string;
  status: TransferStatus;
  reviewed_by: number | null;
  reviewer_username: string | null;
  review_note: string;
  reviewed_at: string | null;
  created_at: string;
};

export type RosterOverview = {
  tournaments: RosterTournament[];
  teams: RosterTeam[];
  players: RosterPlayer[];
  requests: TransferRequest[];
  nextCursor: number | null;
};

export type TransferDraft = {
  tournament?: Pick<RosterTournament, "tournament_id" | "status" | "locked">;
  teamId?: number;
  playerId?: number;
  action: "add" | "remove";
  proposedRole: string;
  note: string;
  activePlayerIds: number[];
};

export function validateTransferDraft(draft: TransferDraft): string | null {
  if (!draft.tournament || draft.tournament.tournament_id <= 0) {
    return "Choose a tournament.";
  }
  if (["completed", "cancelled"].includes(draft.tournament.status)) {
    return "Transfers are closed for completed or cancelled tournaments.";
  }
  if (draft.tournament.locked) {
    return "Roster is locked for this tournament.";
  }
  if (!draft.teamId || draft.teamId <= 0) {
    return "Choose a team.";
  }
  if (!draft.playerId || draft.playerId <= 0) {
    return "Choose a player.";
  }
  const isActive = draft.activePlayerIds.includes(draft.playerId);
  if (draft.action === "add" && isActive) {
    return "Player is already on this team's active roster.";
  }
  if (draft.action === "remove" && !isActive) {
    return "Player is not currently active on this team.";
  }
  if (draft.action === "add") {
    const role = draft.proposedRole.trim();
    if (!role) return "Enter a proposed role for the player.";
    if (role.length > 40) return "Proposed role must be 40 characters or fewer.";
  }
  if (draft.note.trim().length > 280) {
    return "Note must be 280 characters or fewer.";
  }
  return null;
}

export function getRosterOverview(
  params: { status?: string; cursor?: number; limit?: number } = {},
): Promise<RosterOverview> {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.cursor) qs.set("cursor", String(params.cursor));
  if (params.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return get(`/v1/rosters/overview${suffix}`);
}

export function createTransferRequest(payload: {
  tournamentId: number;
  teamId: number;
  playerId: number;
  action: "add" | "remove";
  proposedRole: string;
  note: string;
}): Promise<TransferRequest> {
  return post("/v1/rosters/requests", payload);
}

export function cancelTransferRequest(
  requestId: number,
): Promise<TransferRequest> {
  return post(`/v1/rosters/requests/${requestId}/cancel`, {});
}

export function reviewTransferRequest(
  requestId: number,
  payload: { decision: "approved" | "rejected"; reviewNote: string },
): Promise<TransferRequest> {
  return post(`/v1/rosters/requests/${requestId}/review`, payload);
}

export function setRosterLock(
  tournamentId: number,
  payload: { locked: boolean; lockReason: string },
): Promise<{
  tournament_id: number;
  locked: boolean;
  lock_reason: string;
  locked_by: number | null;
  locked_at: string | null;
  updated_at: string;
}> {
  return put(`/v1/rosters/locks/${tournamentId}`, payload);
}
