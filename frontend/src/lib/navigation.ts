import type { ShellItem } from "../components/AppShell";

const userNav = [
  { label: "Overview", to: "/" },
  { label: "Tournaments", to: "/tournaments" },
  { label: "Matches", to: "/matches" },
  { label: "Leaderboard", to: "/leaderboard" },
  {
    label: "Workspace",
    links: [
      { label: "Teams", to: "/teams" },
      { label: "Players", to: "/players" },
      { label: "Sponsors", to: "/sponsors" },
      { label: "Query Lab", to: "/queries" },
    ],
  },
] satisfies readonly ShellItem[];

export const adminLinks = [
  { label: "Admin overview", to: "/admin" },
  { label: "Tournaments", to: "/admin/tournaments" },
  { label: "Matches", to: "/admin/matches" },
  { label: "Teams & players", to: "/admin/teams" },
  { label: "Sponsors", to: "/admin/sponsors" },
];

export function navigationFor(role?: "admin" | "viewer"): readonly ShellItem[] {
  if (role === "admin")
    return [...userNav, { label: "Admin", links: adminLinks }];
  if (role === "viewer") return userNav;
  return [{ label: "Overview", to: "/" }];
}
