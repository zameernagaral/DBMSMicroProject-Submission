import { useEffect, useState } from "react";
import { CalendarPlus, Flag, Radio } from "lucide-react";
import EntityTable from "../components/EntityTable";
import { entityPages } from "./entities";
import { del, get, post } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Button, ErrorNote, Panel, SectionHeading } from "../components/Panel";
import Toast from "../components/Toast";

function CompetitionActions({ onUpdated }) {
  const { user } = useAuth();
  const [tournaments, setTournaments] = useState([]),
    [teams, setTeams] = useState([]),
    [venues, setVenues] = useState([]),
    [registrations, setRegistrations] = useState([]),
    [matches, setMatches] = useState([]),
    [participants, setParticipants] = useState([]),
    [selectedMatchId, setSelectedMatchId] = useState(""),
    [selectedTournamentId, setSelectedTournamentId] = useState("");
  const [notice, setNotice] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function refreshMatches() {
    const data = await get("/matches?page=1&limit=100");
    const active = (data.data || []).filter(
      (row) => row.status === "scheduled" || row.status === "live",
    );
    setMatches(active);
    setSelectedMatchId((current) =>
      active.some((row) => String(row.match_id) === String(current))
        ? current
        : String(active[0]?.match_id || ""),
    );
  }
  useEffect(() => {
    Promise.all([
      get("/tournaments?page=1&limit=100"),
      get("/teams?page=1&limit=100"),
      get("/venues?page=1&limit=100"),
      get("/tournament_teams?page=1&limit=100"),
      get("/match_teams?page=1&limit=100"),
      refreshMatches(),
    ])
      .then(([t, te, v, r, p]) => {
        setTournaments(t.data || []);
        setTeams(te.data || []);
        setVenues(v.data || []);
        setRegistrations(r.data || []);
        setParticipants(p.data || []);
        setSelectedTournamentId(String(t.data?.[0]?.tournament_id || ""));
      })
      .catch((err) => setError(err.message));
  }, []);
  if (user?.role !== "admin") return null;
  async function schedule(event) {
    event.preventDefault();
    const form = event.currentTarget,
      f = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const result = await post(
        `/tournaments/${f.get("tournament_id")}/schedule`,
        {
          venue_id: f.get("venue_id") ? Number(f.get("venue_id")) : null,
          round_number: Number(f.get("round_number")),
          match_number: Number(f.get("match_number")),
          scheduled_at: f.get("scheduled_at").replace("T", " "),
          team_1: Number(f.get("team_1")),
          team_2: Number(f.get("team_2")),
        },
      );
      const id = result.match_id;
      setNotice({
        message: "Match scheduled.",
        undo: async () => {
          try {
            await del(`/matches/${id}`);
            setNotice({ message: "Match scheduling undone." });
            await refreshMatches();
            onUpdated();
          } catch (err) {
            setNotice({
              message: `Could not undo match scheduling. ${err.message}`,
            });
          }
        },
      });
      form.reset();
      await refreshMatches();
      onUpdated();
    } catch (err) {
      setError(`Could not schedule the match. ${err.message}`);
    } finally {
      setBusy(false);
    }
  }
  async function result(event) {
    event.preventDefault();
    const form = event.currentTarget,
      f = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await post(`/matches/${f.get("match_id")}/result`, {
        team_1: Number(f.get("team_1")),
        score_1: Number(f.get("score_1")),
        team_2: Number(f.get("team_2")),
        score_2: Number(f.get("score_2")),
      });
      setNotice("Match result saved. Team points were updated.");
      onUpdated();
      form.reset();
      await refreshMatches();
    } catch (err) {
      setError(`Could not save the result. ${err.message}`);
    } finally {
      setBusy(false);
    }
  }
  const selectedSides = participants
    .filter((item) => String(item.match_id) === String(selectedMatchId))
    .sort((a, b) => a.slot_number - b.slot_number);
  const matchupTeams = selectedSides.length
    ? selectedSides
        .map((side) =>
          teams.find((team) => String(team.team_id) === String(side.team_id)),
        )
        .filter(Boolean)
    : teams;
  const registeredTeams = registrations
    .filter(
      (item) => String(item.tournament_id) === String(selectedTournamentId),
    )
    .map((item) =>
      teams.find((team) => String(team.team_id) === String(item.team_id)),
    )
    .filter(Boolean);
  return (
    <div className="mb-8">
      <ErrorNote message={error} />
      <Toast
        message={notice?.message}
        actionLabel={notice?.undo ? "Undo" : undefined}
        onAction={notice?.undo}
        onDismiss={() => setNotice(null)}
      />
      <div className="grid grid-cols-2 gap-4 max-xl:grid-cols-1">
        <Panel className="p-4">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold">
            <CalendarPlus size={17} className="text-muted" />
            Schedule a match
          </h2>
          <form onSubmit={schedule} className="grid grid-cols-2 gap-3">
            <label className="col-span-2 text-sm font-medium">
              Tournament
              <select
                name="tournament_id"
                required
                value={selectedTournamentId}
                onChange={(event) =>
                  setSelectedTournamentId(event.target.value)
                }
                className="field mt-1"
              >
                {tournaments.map((t) => (
                  <option key={t.tournament_id} value={t.tournament_id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Team one
              <select
                name="team_1"
                required
                className="field mt-1"
                disabled={registeredTeams.length < 2}
              >
                <option value="">Choose a team</option>
                {registeredTeams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Team two
              <select
                name="team_2"
                required
                className="field mt-1"
                disabled={registeredTeams.length < 2}
              >
                <option value="">Choose a team</option>
                {registeredTeams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Venue
              <select name="venue_id" className="field mt-1">
                <option value="">No venue selected</option>
                {venues.map((v) => (
                  <option key={v.venue_id} value={v.venue_id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Round
              <input
                name="round_number"
                required
                type="number"
                min="1"
                className="field mt-1"
              />
            </label>
            <label className="text-sm font-medium">
              Match number
              <input
                name="match_number"
                required
                type="number"
                min="1"
                className="field mt-1"
              />
            </label>
            <label className="text-sm font-medium">
              Start time
              <input
                name="scheduled_at"
                required
                type="datetime-local"
                className="field mt-1"
              />
            </label>
            {registeredTeams.length < 2 && (
              <p className="col-span-2 text-sm text-muted">
                Register at least two teams for this tournament before
                scheduling a match.
              </p>
            )}
            <div className="col-span-2">
              <Button disabled={busy || registeredTeams.length < 2}>
                <CalendarPlus size={15} />
                {busy ? "Scheduling…" : "Schedule match"}
              </Button>
            </div>
          </form>
        </Panel>
        <Panel className="p-4">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold">
            <Flag size={17} className="text-muted" />
            Save a match result
          </h2>
          <form onSubmit={result} className="grid grid-cols-2 gap-3">
            <label className="col-span-2 text-sm font-medium">
              Match
              <select
                name="match_id"
                required
                value={selectedMatchId}
                onChange={(event) => setSelectedMatchId(event.target.value)}
                className="field mt-1"
              >
                {matches.length ? (
                  matches.map((m) => (
                    <option key={m.match_id} value={m.match_id}>
                      {tournaments.find(
                        (t) =>
                          String(t.tournament_id) === String(m.tournament_id),
                      )?.name || "Tournament"}{" "}
                      · Round {m.round_number}, match {m.match_number}
                    </option>
                  ))
                ) : (
                  <option value="">No scheduled matches</option>
                )}
              </select>
            </label>
            <label className="text-sm font-medium">
              Team one
              <select name="team_1" required className="field mt-1">
                {matchupTeams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Score
              <input
                name="score_1"
                required
                type="number"
                min="0"
                className="field mt-1"
              />
            </label>
            <label className="text-sm font-medium">
              Team two
              <select name="team_2" required className="field mt-1">
                {matchupTeams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Score
              <input
                name="score_2"
                required
                type="number"
                min="0"
                className="field mt-1"
              />
            </label>
            <div className="col-span-2">
              <Button disabled={busy}>
                <Radio size={15} />
                {busy ? "Saving…" : "Save result"}
              </Button>
              <span className="ml-3 text-xs text-muted">
                The winner earns team points automatically.
              </span>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}
export default function Matches() {
  const [refresh, setRefresh] = useState(0);
  return (
    <>
      <CompetitionActions onUpdated={() => setRefresh((value) => value + 1)} />
      <EntityTable key={refresh} config={entityPages.matches} />
    </>
  );
}
