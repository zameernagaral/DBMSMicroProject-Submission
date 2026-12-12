import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  CircleDollarSign,
  ClipboardList,
  Gamepad2,
  Users,
  Trophy,
  Swords,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";
import { get } from "../lib/api";
import { ErrorNote, Loading, Panel, SectionHeading } from "../components/Panel";

const cards = [
  { key: "teams", label: "Teams registered", icon: Gamepad2, to: "/teams" },
  { key: "players", label: "Player profiles", icon: Users, to: "/players" },
  {
    key: "tournaments",
    label: "Tournaments",
    icon: Trophy,
    to: "/tournaments",
  },
  {
    key: "upcoming_matches",
    label: "Upcoming matches",
    icon: CalendarClock,
    to: "/matches",
  },
];

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    get("/analytics/dashboard")
      .then(setStats)
      .catch((err) => setError(err.message));
  }, []);
  return (
    <div className="dashboard">
      <ErrorNote message={error} />
      {!stats ? (
        <Loading label="Loading live operations…" />
      ) : (
        <>
          <div className="mb-3">
            <h2 className="text-3xl font-normal">Season totals</h2>
          </div>
          <div className="grid grid-cols-4 gap-3 max-xl:grid-cols-2">
            {cards.map(({ key, label, icon: Icon, to }) => (
              <Link
                to={to}
                key={key}
                className="group rounded-sm border border-line bg-panel p-4 hover:border-accent/40"
              >
                <div className="flex items-center gap-2">
                  <Icon size={16} className="text-muted" />
                  <span className="text-sm text-muted">{label}</span>
                </div>
                <div className="mt-3 font-display text-4xl font-bold">
                  {Number(stats[key]).toLocaleString()}
                </div>
              </Link>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-[1.4fr_1fr] gap-4 max-lg:grid-cols-1">
            <Panel className="overflow-hidden">
              <div className="border-b border-line p-4">
                <h2 className="text-3xl font-normal">Competition activity</h2>
              </div>
              <div className="grid grid-cols-2 divide-x divide-line">
                <div className="p-5">
                  <div className="text-sm text-muted">Completed matches</div>
                  <div className="mt-2 font-display text-3xl font-bold">
                    {Number(stats.completed_matches).toLocaleString()}
                  </div>
                  <div className="mt-2 h-1 rounded-full bg-bg">
                    <div
                      className="h-1 rounded-full bg-accent"
                      style={{
                        width: `${Math.min(100, (stats.completed_matches / (stats.completed_matches + stats.upcoming_matches || 1)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-sm text-muted">Sponsor funding</div>
                  <div className="mt-2 flex items-center gap-2 font-display text-2xl font-bold">
                    <CircleDollarSign size={20} />
                    {new Intl.NumberFormat(undefined, {
                      style: "currency",
                      currency: "USD",
                      maximumFractionDigits: 0,
                    }).format(stats.sponsorship_total)}
                  </div>
                  <div className="mt-2 text-xs text-muted">
                    Across tournament agreements
                  </div>
                </div>
              </div>
            </Panel>
            <Panel className="p-4">
              <h2 className="mb-3 text-3xl font-normal">Shortcuts</h2>
              <div className="space-y-2">
                {[
                  [Swords, "Open match schedule", "/matches"],
                  [Trophy, "View tournament standings", "/tournaments"],
                  [ClipboardList, "Request a roster transfer", "/rosters"],
                  [Zap, "Run a SQL query", "/queries"],
                ].map(([Icon, label, to]) => (
                  <Link
                    to={to}
                    key={to}
                    className="flex items-center gap-3 rounded-md border border-line bg-surface p-3 text-sm font-semibold text-ink hover:border-accent/40"
                  >
                    <Icon size={16} className="text-muted" />
                    {label}
                    <ArrowUpRight size={14} className="ml-auto text-muted" />
                  </Link>
                ))}
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
