import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Activity } from "lucide-react";
import { api } from "../lib/api";

const titles = {
  "/": [
    "Overview",
    "See current event activity, team totals, and useful next steps.",
  ],
  "/teams": [
    "Teams",
    "Find teams, review active rosters, and update team details.",
  ],
  "/players": ["Players", "Find player profiles and see their current teams."],
  "/tournaments": [
    "Tournaments",
    "Manage event dates, venues, prize pools, and standings.",
  ],
  "/matches": [
    "Matches",
    "Schedule fixtures, record results, and review the match list.",
  ],
  "/sponsors": [
    "Sponsors",
    "Manage partner details and tournament funding agreements.",
  ],
  "/leaderboard": [
    "Leaderboard",
    "Compare team rankings and points across games.",
  ],
  "/queries": ["Run Query", "Build, run, save, and review SQL queries."],
};

export default function Layout({ children }) {
  const location = useLocation();
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    api("/health")
      .then(() => setConnected(true))
      .catch(() => setConnected(false));
  }, []);
  const [title, subtitle] = titles[location.pathname.replace(/^\/admin(?=\/)/, "")] || [
    "Admin overview",
    "Manage competition records and operations.",
  ];
  return (
    <>
        <header className="page-heading">
          <div>
            <h1>{title}</h1>
            <p className="mt-1 text-sm text-muted">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2 rounded-sm border border-line bg-panel px-3 py-2 text-xs text-slate-300">
            <Activity
              size={13}
              className={connected ? "text-win" : "text-loss"}
            />{" "}
            {connected ? "API connected" : "API offline"}
          </div>
        </header>
        {children}
    </>
  );
}
