import { lazy, Suspense, type ReactNode } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  matchPath,
  useLocation,
} from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { AppShell } from "./components/AppShell";
import Layout from "./components/Layout";
import {
  LoadingSkeleton,
  NotFound,
  RouteErrorBoundary,
} from "./components/RouteStates";
import Login from "./pages/Login";
import EntityTable from "./components/EntityTable";
import { entityPages } from "./pages/entities";
import { adminLinks, navigationFor } from "./lib/navigation";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Tournaments = lazy(() => import("./pages/Tournaments"));
const Matches = lazy(() => import("./pages/Matches"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const QueryLab = lazy(() => import("./pages/QueryLab"));
const Sponsors = lazy(() => import("./pages/Sponsors"));
const DevKit = import.meta.env.DEV
  ? lazy(() => import("./pages/DevKit"))
  : null;

function Protected({
  children,
  adminOnly = false,
}: {
  children: ReactNode;
  adminOnly?: boolean;
}) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== "admin") return <NotFound />;
  return <Layout>{children}</Layout>;
}

function AdminOverview() {
  return (
    <ul className="admin-links">
      {adminLinks.slice(1).map(({ label, to }) => (
        <li key={to}>
          <Link to={to}>{label}</Link>
        </li>
      ))}
    </ul>
  );
}

function AdminTeams() {
  return (
    <div className="admin-links">
      <EntityTable config={entityPages.teams} />
      <EntityTable config={entityPages.players} />
    </div>
  );
}

export default function App() {
  const { user, logout } = useAuth();
  const { key, pathname } = useLocation();
  const kitRoute = DevKit && matchPath("/dev/kit", pathname);
  const account = user
    ? { username: user.username, signOut: logout }
    : undefined;
  return (
    <AppShell
      navItems={navigationFor(kitRoute ? "admin" : user?.role)}
      account={account}
    >
      <RouteErrorBoundary key={key}>
        <Suspense fallback={<LoadingSkeleton />}>
          <Routes>
            <Route
              path="/login"
              element={user ? <Navigate to="/" replace /> : <Login />}
            />
            <Route
              path="/"
              element={
                <Protected>
                  <Dashboard />
                </Protected>
              }
            />
            <Route
              path="/teams"
              element={
                <Protected>
                  <EntityTable config={entityPages.teams} />
                </Protected>
              }
            />
            <Route
              path="/players"
              element={
                <Protected>
                  <EntityTable config={entityPages.players} />
                </Protected>
              }
            />
            <Route
              path="/tournaments"
              element={
                <Protected>
                  <Tournaments />
                </Protected>
              }
            />
            <Route
              path="/matches"
              element={
                <Protected>
                  <Matches />
                </Protected>
              }
            />
            <Route
              path="/sponsors"
              element={
                <Protected>
                  <Sponsors />
                </Protected>
              }
            />
            <Route
              path="/leaderboard"
              element={
                <Protected>
                  <Leaderboard />
                </Protected>
              }
            />
            <Route
              path="/queries"
              element={
                <Protected>
                  <QueryLab />
                </Protected>
              }
            />
            <Route
              path="/admin"
              element={
                <Protected adminOnly>
                  <AdminOverview />
                </Protected>
              }
            />
            <Route
              path="/admin/tournaments"
              element={
                <Protected adminOnly>
                  <Tournaments />
                </Protected>
              }
            />
            <Route
              path="/admin/matches"
              element={
                <Protected adminOnly>
                  <Matches />
                </Protected>
              }
            />
            <Route
              path="/admin/teams"
              element={
                <Protected adminOnly>
                  <AdminTeams />
                </Protected>
              }
            />
            <Route
              path="/admin/sponsors"
              element={
                <Protected adminOnly>
                  <Sponsors />
                </Protected>
              }
            />
            {DevKit && <Route path="/dev/kit" element={<DevKit />} />}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </AppShell>
  );
}
