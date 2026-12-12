import { useEffect, useMemo, useState } from "react";
import { GitBranch, CalendarDays, Crown, RadioTower } from "lucide-react";
import EntityTable from "../components/EntityTable";
import { entityPages } from "./entities";
import { del, get, post } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import {
  Button,
  ErrorNote,
  Loading,
  Panel,
  SectionHeading,
} from "../components/Panel";
import Toast from "../components/Toast";

function TournamentInsights() {
  const [tournaments, setTournaments] = useState([]);
  const [selected, setSelected] = useState("");
  const [standings, setStandings] = useState([]);
  const [matches, setMatches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [teamId, setTeamId] = useState("");
  const [seed, setSeed] = useState("");
  const { user } = useAuth();
  useEffect(() => {
    Promise.all([
      get("/tournaments?page=1&limit=100"),
      get("/teams?page=1&limit=100"),
    ])
      .then(([t, te]) => {
        setTournaments(t.data || []);
        setTeams(te.data || []);
        if (t.data?.length) setSelected(String(t.data[0].tournament_id));
      })
      .catch((err) => setError(err.message));
  }, []);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    setLoading(true);
    Promise.all([
      get(`/analytics/standings/${selected}`),
      get("/matches?page=1&limit=100"),
      get("/match_teams?page=1&limit=100"),
      get("/match_results?page=1&limit=100"),
    ])
      .then(([s, m, p, r]) => {
        if (!active) return;
        setStandings(s);
        setMatches(
          (m.data || []).filter(
            (row) => String(row.tournament_id) === selected,
          ),
        );
        setParticipants(p.data || []);
        setResults(r.data || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [selected]);
  async function registerTeam(event) {
    event.preventDefault();
    setError("");
    const tournamentId = selected,
      registeredTeam = teamId,
      registeredSeed = seed ? Number(seed) : null;
    try {
      await post(`/tournaments/${tournamentId}/register/${registeredTeam}`, {
        seed_number: registeredSeed,
      });
      setNotice({
        message: `${teamNames[registeredTeam] || "Team"} registered.`,
        undo: async () => {
          try {
            await del(`/tournament_teams/${tournamentId},${registeredTeam}`);
            const data = await get(`/analytics/standings/${tournamentId}`);
            setStandings(data);
            setNotice({ message: "Team registration undone." });
          } catch (err) {
            setNotice({
              message: `Could not undo team registration. ${err.message}`,
            });
          }
        },
      });
      setTeamId("");
      setSeed("");
      const data = await get(`/analytics/standings/${selected}`);
      setStandings(data);
    } catch (err) {
      setError(`Could not register this team. ${err.message}`);
    }
  }
  const teamNames = useMemo(
    () => Object.fromEntries(teams.map((team) => [team.team_id, team.name])),
    [teams],
  );
  const rounds = useMemo(() => {
    const map = {};
    for (const match of matches) {
      const slot = match.round_number || 1;
      (map[slot] ||= []).push(match);
    }
    return Object.entries(map).sort((a, b) => Number(a[0]) - Number(b[0]));
  }, [matches]);
  const matchDetails = (match) => {
    const p = participants
      .filter((row) => row.match_id === match.match_id)
      .sort((a, b) => a.slot_number - b.slot_number);
    return p.map((person) => ({
      name: teamNames[person.team_id] || `Team ${person.team_id}`,
      result: results.find(
        (r) => r.match_id === match.match_id && r.team_id === person.team_id,
      ),
    }));
  };
  return (
    <div className="mt-8">
      <SectionHeading
        title="Standings and bracket"
        aside={
          <label className="text-sm font-medium">
            Tournament
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="field mt-1 max-w-64"
            >
              {tournaments.map((t) => (
                <option key={t.tournament_id} value={t.tournament_id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        }
      />
      <ErrorNote message={error} />
      <Toast
        message={notice?.message}
        actionLabel={notice?.undo ? "Undo" : undefined}
        onAction={notice?.undo}
        onDismiss={() => setNotice(null)}
      />
      {user?.role === "admin" && (
        <form
          onSubmit={registerTeam}
          className="mb-4 flex flex-wrap items-end gap-3 rounded-md border border-line bg-panel p-3"
        >
          <label className="text-sm font-medium">
            Team
            <select
              required
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              className="field mt-1"
            >
              <option value="">Choose a team</option>
              {teams.map((team) => (
                <option key={team.team_id} value={team.team_id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Seed <span className="font-normal text-muted">(optional)</span>
            <input
              type="number"
              min="1"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              className="field mt-1 w-28"
            />
          </label>
          <Button disabled={!selected || !teamId}>Register team</Button>
        </form>
      )}
      <div className="grid grid-cols-[.8fr_1.2fr] gap-4 max-xl:grid-cols-1">
        <Panel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line p-4">
            <Crown size={17} className="text-muted" />
            <h2 className="text-xl font-semibold">Standings</h2>
          </div>
          {loading ? (
            <Loading />
          ) : standings.length ? (
            <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2">
              {standings.map((row) => (
                <div
                  key={row.team_id}
                  className="rounded-md border border-line bg-surface p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="truncate text-sm font-semibold">
                      {row.team_name}
                    </div>
                    <span className="font-display text-lg font-bold">
                      #{Number(row.standing).toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 border-t border-line pt-2.5">
                    {[
                      ["Wins", row.wins],
                      ["Losses", row.losses],
                      ["Played", row.matches_played],
                      ["Score", row.score_for],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <div className="font-semibold tabular-nums">
                          {Number(value || 0).toLocaleString()}
                        </div>
                        <div className="mt-0.5 text-xs text-muted">{label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-muted">
              No teams are registered yet. Register a team above to start the
              standings.
            </div>
          )}
        </Panel>
        <Panel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line p-4">
            <GitBranch size={17} className="text-accent" />
            <h2 className="text-xl font-semibold">Match schedule</h2>
            <span className="ml-auto text-xs text-muted">
              {matches.length} matches
            </span>
          </div>
          {loading ? (
            <Loading />
          ) : matches.length ? (
            <div className="flex gap-4 overflow-x-auto p-4">
              {rounds.map(([round, items]) => (
                <div key={round} className="w-56 shrink-0">
                  <h3 className="mb-2 text-base font-semibold">
                    Round {round}
                  </h3>
                  <div className="space-y-2">
                    {items.map((match) => (
                      <div
                        key={match.match_id}
                        className="rounded-md border border-line bg-surface p-3"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs text-muted">
                            Match {match.match_number}
                          </span>
                          <span
                            className={`status-badge status-${match.status === "live" ? "live" : match.status === "completed" ? "completed" : "scheduled"}`}
                          >
                            {match.status}
                          </span>
                        </div>
                        {matchDetails(match).map(({ name, result }, i) => (
                          <div
                            key={`${match.match_id}-${i}`}
                            className={`flex items-center justify-between py-1 text-sm ${result?.is_winner ? "font-bold text-ink" : "text-muted"}`}
                          >
                            <span className="max-w-36 truncate">{name}</span>
                            <span className="font-semibold tabular-nums">
                              {result?.score ?? "—"}
                            </span>
                          </div>
                        ))}
                        <div className="mt-2 flex items-center gap-1 border-t border-line pt-2 text-xs text-muted">
                          <CalendarDays size={13} />
                          {new Date(match.scheduled_at).toLocaleString(
                            undefined,
                            { dateStyle: "medium", timeStyle: "short" },
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-10 text-center text-sm text-muted">
              <RadioTower size={22} className="mx-auto mb-2" />
              No matches scheduled yet. Schedule a match from the Matches page.
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default function Tournaments() {
  return (
    <>
      <EntityTable config={entityPages.tournaments} />
      <TournamentInsights />
    </>
  );
}
