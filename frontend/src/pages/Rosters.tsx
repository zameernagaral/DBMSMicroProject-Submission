import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import {
  SignatureButton,
  SignatureCard,
  SignatureEmptyState,
  SignatureInput,
} from "../components/signature/components";
import {
  cancelTransferRequest,
  createTransferRequest,
  getRosterOverview,
  validateTransferDraft,
  type RosterOverview,
  type TransferRequest,
} from "../lib/rosters";

const badgeClass: Record<string, string> = {
  pending: "status-registration",
  approved: "status-completed",
  rejected: "status-cancelled",
  cancelled: "status-planned",
};

export default function Rosters() {
  const [data, setData] = useState<RosterOverview | null>(null);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [tournamentId, setTournamentId] = useState<number>(0);
  const [teamId, setTeamId] = useState<number>(0);
  const [action, setAction] = useState<"add" | "remove">("add");
  const [playerId, setPlayerId] = useState<number>(0);
  const [proposedRole, setProposedRole] = useState("Starter");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");

  const tournamentSelectId = useId();
  const teamSelectId = useId();
  const actionSelectId = useId();
  const playerSelectId = useId();

  const fetchOverview = useCallback(async () => {
    const overview = await getRosterOverview();
    return overview;
  }, []);

  const applyOverview = useCallback((overview: RosterOverview) => {
    setData(overview);
    setError("");
    setTournamentId((prev) => {
      if (prev && overview.tournaments.some((t) => Number(t.tournament_id) === prev)) {
        return prev;
      }
      const preferred =
        overview.tournaments.find(
          (t) => !t.locked && !["completed", "cancelled"].includes(t.status),
        ) ?? overview.tournaments[0];
      return preferred ? Number(preferred.tournament_id) : 0;
    });
    setTeamId((prev) => {
      if (prev && overview.teams.some((t) => Number(t.team_id) === prev)) {
        return prev;
      }
      return overview.teams[0] ? Number(overview.teams[0].team_id) : 0;
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const overview = await fetchOverview();
      applyOverview(overview);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [fetchOverview, applyOverview]);

  useEffect(() => {
    let active = true;
    fetchOverview()
      .then((overview) => {
        if (active) applyOverview(overview);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, [fetchOverview, applyOverview]);

  const selectedTournament = useMemo(
    () =>
      data?.tournaments.find((t) => Number(t.tournament_id) === tournamentId),
    [data, tournamentId],
  );

  const selectedTeam = useMemo(
    () => data?.teams.find((t) => Number(t.team_id) === teamId),
    [data, teamId],
  );

  const activePlayerIds = useMemo(
    () => (selectedTeam?.active_members ?? []).map((m) => Number(m.player_id)),
    [selectedTeam],
  );

  const selectablePlayers = useMemo(() => {
    if (!data) return [];
    const activeSet = new Set(activePlayerIds);
    return action === "remove"
      ? data.players.filter((p) => activeSet.has(Number(p.player_id)))
      : data.players.filter((p) => !activeSet.has(Number(p.player_id)));
  }, [data, activePlayerIds, action]);

  useEffect(() => {
    if (!selectablePlayers.length) {
      setPlayerId(0);
      return;
    }
    if (!selectablePlayers.some((p) => Number(p.player_id) === playerId)) {
      setPlayerId(Number(selectablePlayers[0].player_id));
    }
  }, [selectablePlayers, playerId]);

  const draftError = useMemo(
    () =>
      validateTransferDraft({
        tournament: selectedTournament
          ? {
              tournament_id: Number(selectedTournament.tournament_id),
              status: selectedTournament.status,
              locked: Boolean(selectedTournament.locked),
            }
          : undefined,
        teamId,
        playerId,
        action,
        proposedRole,
        note,
        activePlayerIds,
      }),
    [
      selectedTournament,
      teamId,
      playerId,
      action,
      proposedRole,
      note,
      activePlayerIds,
    ],
  );

  async function submitTransfer(event: FormEvent) {
    event.preventDefault();
    setStatusMessage("");
    if (draftError) {
      setFormError(draftError);
      return;
    }
    if (!data || !selectedTournament || !selectedTeam) return;
    const chosenPlayer = data.players.find(
      (p) => Number(p.player_id) === playerId,
    );
    if (!chosenPlayer) return;

    setFormError("");
    setBusy(true);
    const tempId = -Date.now();
    const optimistic: TransferRequest = {
      request_id: tempId,
      tournament_id: tournamentId,
      tournament_name: selectedTournament.name,
      team_id: teamId,
      team_name: selectedTeam.name,
      player_id: playerId,
      gamer_tag: chosenPlayer.gamer_tag,
      requested_by: 0,
      requester_username: "you",
      action,
      proposed_role: action === "remove" ? "Removal" : proposedRole.trim(),
      note: note.trim(),
      status: "pending",
      reviewed_by: null,
      reviewer_username: null,
      review_note: "",
      reviewed_at: null,
      created_at: new Date().toISOString(),
    };

    setData((prev) =>
      prev ? { ...prev, requests: [optimistic, ...prev.requests] } : prev,
    );

    try {
      const created = await createTransferRequest({
        tournamentId,
        teamId,
        playerId,
        action,
        proposedRole: action === "remove" ? "Removal" : proposedRole.trim(),
        note: note.trim(),
      });
      setData((prev) => {
        if (!prev) return prev;
        const hasTemp = prev.requests.some((item) => item.request_id === tempId);
        const requests = hasTemp
          ? prev.requests.map((item) =>
              item.request_id === tempId ? created : item,
            )
          : [
              created,
              ...prev.requests.filter(
                (item) => Number(item.request_id) !== Number(created.request_id),
              ),
            ];
        return { ...prev, requests };
      });
      setNote("");
      setStatusMessage("Transfer request submitted for admin review.");
    } catch (err) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              requests: prev.requests.filter((item) => item.request_id !== tempId),
            }
          : prev,
      );
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function cancelRequest(requestId: number) {
    if (!data) return;
    setStatusMessage("");
    setFormError("");
    const snapshot = data.requests;
    setData((prev) =>
      prev
        ? {
            ...prev,
            requests: prev.requests.map((item) =>
              Number(item.request_id) === requestId
                ? { ...item, status: "cancelled" }
                : item,
            ),
          }
        : prev,
    );
    try {
      const updated = await cancelTransferRequest(requestId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              requests: prev.requests.map((item) =>
                Number(item.request_id) === requestId ? updated : item,
              ),
            }
          : prev,
      );
      setStatusMessage("Transfer request cancelled.");
    } catch (err) {
      setData((prev) => (prev ? { ...prev, requests: snapshot } : prev));
      setError((err as Error).message);
    }
  }

  if (error && !data) {
    return (
      <SignatureCard heading="Unable to load rosters">
        <p role="alert">{error}</p>
        <div className="signature-actions">
          <SignatureButton variant="secondary" onClick={() => void load()}>
            Retry
          </SignatureButton>
        </div>
      </SignatureCard>
    );
  }

  if (!data) {
    return <p role="status">Loading roster locks and transfer requests…</p>;
  }

  return (
    <div className="grid min-w-0 gap-6">
      {error && <p role="alert">{error}</p>}
      {statusMessage && (
        <p role="status" className="text-sm font-medium text-ink">
          {statusMessage}
        </p>
      )}

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <SignatureCard heading="Request a roster transfer">
          <form onSubmit={submitTransfer} className="w-full" noValidate>
            <div className="signature-field">
              <label htmlFor={tournamentSelectId}>Tournament</label>
              <select
                id={tournamentSelectId}
                className="field"
                value={tournamentId}
                onChange={(e) => {
                  setTournamentId(Number(e.target.value));
                  setFormError("");
                }}
              >
                {data.tournaments.map((t) => (
                  <option key={t.tournament_id} value={t.tournament_id}>
                    {t.name} ({t.locked ? "Locked" : t.status})
                  </option>
                ))}
              </select>
              {selectedTournament?.locked && (
                <p role="alert">
                  Locked: {selectedTournament.lock_reason || "Roster changes are paused for this event."}
                </p>
              )}
            </div>

            <div className="signature-field">
              <label htmlFor={teamSelectId}>Team</label>
              <select
                id={teamSelectId}
                className="field"
                value={teamId}
                onChange={(e) => {
                  setTeamId(Number(e.target.value));
                  setFormError("");
                }}
              >
                {data.teams.map((team) => (
                  <option key={team.team_id} value={team.team_id}>
                    {team.name} · {team.game_name} ({team.active_count} active)
                  </option>
                ))}
              </select>
            </div>

            <div className="signature-field">
              <label htmlFor={actionSelectId}>Transfer action</label>
              <select
                id={actionSelectId}
                className="field"
                value={action}
                onChange={(e) => {
                  setAction(e.target.value as "add" | "remove");
                  setFormError("");
                }}
              >
                <option value="add">Add player to active roster</option>
                <option value="remove">Remove player from active roster</option>
              </select>
            </div>

            <div className="signature-field">
              <label htmlFor={playerSelectId}>Player</label>
              <select
                id={playerSelectId}
                className="field"
                value={playerId}
                onChange={(e) => {
                  setPlayerId(Number(e.target.value));
                  setFormError("");
                }}
                disabled={!selectablePlayers.length}
              >
                {selectablePlayers.length ? (
                  selectablePlayers.map((player) => (
                    <option key={player.player_id} value={player.player_id}>
                      {player.gamer_tag} ({player.country})
                    </option>
                  ))
                ) : (
                  <option value={0}>No eligible players</option>
                )}
              </select>
            </div>

            {action === "add" && (
              <SignatureInput
                label="Proposed role"
                value={proposedRole}
                onChange={(e) => {
                  setProposedRole(e.target.value);
                  setFormError("");
                }}
                maxLength={40}
                hint="Role on the active roster, such as Captain, Duelist, or Support."
              />
            )}

            <SignatureInput
              label="Transfer note (optional)"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setFormError("");
              }}
              maxLength={280}
              placeholder="Explain why this roster move is needed"
            />

            {formError && <p role="alert">{formError}</p>}

            <SignatureButton
              type="submit"
              disabled={busy || Boolean(selectedTournament?.locked)}
            >
              {busy ? "Submitting…" : "Submit transfer request"}
            </SignatureButton>
          </form>
        </SignatureCard>

        <SignatureCard
          heading={
            selectedTeam
              ? `Active roster · ${selectedTeam.name}`
              : "Active team roster"
          }
        >
          {selectedTeam && selectedTeam.active_members.length > 0 ? (
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Active team roster"
            >
              <table className="w-full text-left text-sm tabular-nums">
                <thead>
                  <tr>
                    <th className="py-2 pr-3">Player</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Country</th>
                    <th className="py-2">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedTeam.active_members.map((member) => (
                    <tr key={member.team_member_id}>
                      <td className="py-2 pr-3 font-medium">{member.gamer_tag}</td>
                      <td className="py-2 pr-3">{member.role}</td>
                      <td className="py-2 pr-3">{member.country}</td>
                      <td className="py-2">
                        {String(member.join_date).slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <SignatureEmptyState title="No active players on this roster">
              Submit an add-player transfer request to populate this team before
              the tournament roster lock takes effect.
            </SignatureEmptyState>
          )}
        </SignatureCard>
      </div>

      <SignatureCard heading="Tournament lock status">
        {data.tournaments.length > 0 ? (
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Tournament lock status"
          >
            <table className="w-full text-left text-sm tabular-nums">
              <thead>
                <tr>
                  <th className="py-2 pr-3">Tournament</th>
                  <th className="py-2 pr-3">Game</th>
                  <th className="py-2 pr-3">Event status</th>
                  <th className="py-2 pr-3">Roster window</th>
                  <th className="py-2">Note</th>
                </tr>
              </thead>
              <tbody>
                {data.tournaments.map((t) => (
                  <tr key={t.tournament_id}>
                    <td className="py-2 pr-3 font-medium">{t.name}</td>
                    <td className="py-2 pr-3">{t.game_name}</td>
                    <td className="py-2 pr-3">
                      <span className={`status-badge status-${t.status}`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`status-badge ${
                          t.locked ? "status-cancelled" : "status-completed"
                        }`}
                      >
                        {t.locked ? "Locked" : "Open"}
                      </span>
                    </td>
                    <td className="py-2 text-muted">
                      {t.lock_reason || "Transfers open"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <SignatureEmptyState title="No tournaments scheduled">
            Tournaments will appear here once an administrator creates an event.
          </SignatureEmptyState>
        )}
      </SignatureCard>

      <SignatureCard heading="My transfer requests">
        {data.requests.length > 0 ? (
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="My transfer requests"
          >
            <table className="w-full text-left text-sm tabular-nums">
              <thead>
                <tr>
                  <th className="py-2 pr-3">Tournament</th>
                  <th className="py-2 pr-3">Team</th>
                  <th className="py-2 pr-3">Player</th>
                  <th className="py-2 pr-3">Move</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Review note</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.requests.map((req) => (
                  <tr key={req.request_id}>
                    <td className="py-2 pr-3 font-medium">
                      {req.tournament_name}
                    </td>
                    <td className="py-2 pr-3">{req.team_name}</td>
                    <td className="py-2 pr-3">{req.gamer_tag}</td>
                    <td className="py-2 pr-3">
                      {req.action === "add"
                        ? `Add (${req.proposed_role})`
                        : "Remove"}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`status-badge ${
                          badgeClass[req.status] ?? "status-planned"
                        }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-muted">
                      {req.review_note || req.note || "—"}
                    </td>
                    <td className="py-2">
                      {req.status === "pending" && req.request_id > 0 ? (
                        <SignatureButton
                          variant="secondary"
                          onClick={() => void cancelRequest(req.request_id)}
                        >
                          Cancel
                        </SignatureButton>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <SignatureEmptyState title="No transfer requests yet">
            Use the request form above to add or remove a player from a team
            roster for an upcoming tournament.
          </SignatureEmptyState>
        )}
      </SignatureCard>
    </div>
  );
}
