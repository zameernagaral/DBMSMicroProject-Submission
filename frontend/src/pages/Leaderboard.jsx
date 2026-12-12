import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { get } from "../lib/api";
import { ErrorNote, Panel, SectionHeading } from "../components/Panel";

export default function Leaderboard() {
  const [rows, setRows] = useState([]);
  const [games, setGames] = useState([]);
  const [error, setError] = useState("");
  const [game, setGame] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    get("/games?page=1&limit=100")
      .then((data) => setGames(data.data || []))
      .catch(() => {});
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    get(`/analytics/leaderboard?game=${encodeURIComponent(game)}`)
      .then((data) => active && setRows(data.rows || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [game]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          !search || row.team_name.toLowerCase().includes(search.toLowerCase()),
      ),
    [rows, search],
  );
  const groups = useMemo(() => {
    const grouped = new Map();
    filtered.forEach((row) =>
      grouped.set(row.game_name, [...(grouped.get(row.game_name) || []), row]),
    );
    return [...grouped.entries()];
  }, [filtered]);
  const number = (value) => Number(value || 0).toLocaleString();

  return (
    <>
      <SectionHeading
        title="Leaderboard"
        aside={
          <div className="flex gap-2">
            <div className="relative">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                aria-label="Search teams"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search teams"
                className="field w-48 pl-8"
              />
            </div>
            <select
              aria-label="Filter by game"
              value={game}
              onChange={(event) => setGame(event.target.value)}
              className="field w-auto"
            >
              <option value="all">All games</option>
              {games.map((item) => (
                <option key={item.game_id} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        }
      />
      <ErrorNote message={error} />
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <div
              key={index}
              className="h-48 animate-pulse rounded-xl border border-line bg-panel"
            />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <Panel>
          <div className="p-10 text-center text-base text-muted">
            No teams match these filters. Clear the search or choose another
            game.
          </div>
        </Panel>
      ) : (
        <div className="space-y-7">
          {groups.map(([gameName, teams]) => (
            <section key={gameName}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-xl font-semibold">{gameName}</h2>
                <span className="text-xs font-medium text-muted">
                  {teams.length} {teams.length === 1 ? "team" : "teams"}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {teams.map((row) => {
                  const rank = Number(row.game_rank);
                  const podium = rank >= 1 && rank <= 3;
                  const rankTone =
                    rank === 1
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : rank === 2
                        ? "border-slate-300 bg-slate-50 text-slate-700"
                        : "border-orange-200 bg-orange-50 text-orange-800";
                  return (
                    <article
                      key={row.team_id}
                      className="group relative flex min-h-[196px] flex-col overflow-hidden rounded-xl border border-line bg-white p-4 shadow-sm transition duration-200 ease-out hover:-translate-y-1 hover:border-accent/30 hover:shadow-lg"
                    >
                      {podium && (
                        <div
                          className={`absolute inset-x-0 top-0 h-1 ${rank === 1 ? "bg-amber-400" : rank === 2 ? "bg-slate-400" : "bg-orange-400"}`}
                        />
                      )}
                      <div className="flex items-start justify-between gap-3 pt-1">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted">
                            {row.region || gameName}
                          </p>
                          <h3
                            className="mt-1 truncate text-xl font-semibold leading-tight"
                            title={row.team_name}
                          >
                            {row.team_name}
                          </h3>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg border px-2.5 py-1 font-display text-sm font-bold ${podium ? rankTone : "border-line bg-slate-50 text-muted"}`}
                        >
                          #{number(rank)}
                        </span>
                      </div>
                      <div className="mt-4 flex items-end justify-between border-b border-line/80 pb-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                            Points
                          </p>
                          <p className="font-display text-3xl font-bold leading-none tabular-nums">
                            {number(row.points)}
                          </p>
                        </div>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                          {Number(row.win_rate || 0).toLocaleString(undefined, {
                            maximumFractionDigits: 1,
                          })}
                          % win rate
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {[
                          ["Wins", row.wins, "text-emerald-700"],
                          ["Losses", row.losses, "text-rose-600"],
                          ["Played", row.matches_played, "text-ink"],
                        ].map(([label, value, tone]) => (
                          <div
                            key={label}
                            className="rounded-lg bg-slate-50/80 px-2.5 py-2"
                          >
                            <p className="text-[10px] font-medium uppercase tracking-wide text-muted">
                              {label}
                            </p>
                            <p
                              className={`mt-0.5 font-display text-lg font-bold tabular-nums ${tone}`}
                            >
                              {number(value)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
