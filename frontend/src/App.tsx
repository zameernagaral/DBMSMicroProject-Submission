import { useEffect, lazy, Suspense, type ReactNode } from "react";
import {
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
import {
  Account,
  Footer,
  Legal,
  PublishedPage,
  CmsSections,
  Program,
  Signup,
  useSite,
  type Site,
} from "./pages/Program";

const Admin = lazy(() => import("./pages/admin/ControlPlane"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Tournaments = lazy(() => import("./pages/Tournaments"));
const Matches = lazy(() => import("./pages/Matches"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const QueryLab = lazy(() => import("./pages/QueryLab"));
const Rosters = lazy(() => import("./pages/Rosters"));
const Sponsors = lazy(() => import("./pages/Sponsors"));
const DevKit = import.meta.env.DEV
  ? lazy(() => import("./pages/DevKit"))
  : null;

function Protected({
  children,
  headings,
}: {
  children: ReactNode;
  headings: Site["headings"];
}) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Layout headings={headings}>{children}</Layout>;
}

function Logout() {
  const { user, logout } = useAuth();
  useEffect(() => {
    if (user) logout();
  }, [user, logout]);
  return user ? <LoadingSkeleton /> : <Navigate to="/login" replace />;
}

export default function App() {
  const { user, logout } = useAuth();
  const { key, pathname } = useLocation();
  const kitRoute = DevKit && matchPath("/dev/kit", pathname);
  const account = user
    ? { username: user.username, signOut: logout }
    : undefined;
  const { site, error } = useSite();
  if (!site)
    return error ? (
      <main className="reading">
        <h1>Site unavailable</h1>
        <p role="alert">{error}</p>
        <button onClick={() => location.reload()}>Retry</button>
      </main>
    ) : (
      <LoadingSkeleton />
    );
  const destination = user?.role === "admin" ? "/admin" : "/dashboard";
  const adminNav = [
    ...site.userNav,
    { label: "Admin", links: site.adminLinks },
  ];
  if (/^\/admin(?:\/|$)/i.test(pathname)) {
    if (!user) return <Navigate to="/login" replace />;
    if (user.role !== "admin") return <Navigate to="/dashboard" replace />;
    return (
      <RouteErrorBoundary key={key}>
        <Suspense fallback={<LoadingSkeleton />}>
          <Admin
            site={site}
            account={{ username: user.username, signOut: logout }}
          />
        </Suspense>
      </RouteErrorBoundary>
    );
  }
  return (
    <AppShell
      navItems={kitRoute ? adminNav : user ? site.userNav : site.publicNav}
      brand={site.wordmark}
      palette={site.theme}
      footer={!kitRoute && <Footer site={site} />}
      account={account}
    >
      <RouteErrorBoundary key={key}>
        <Suspense fallback={<LoadingSkeleton />}>
          <Routes>
            <Route
              path="/login"
              element={user ? <Navigate to={destination} replace /> : <Login />}
            />
            <Route
              path="/"
              element={
                site.maintenance && user?.role !== "admin" ? (
                  <section className="reading">
                    <h1>Maintenance</h1>
                    <p>The tournament program will return shortly.</p>
                  </section>
                ) : (
                  <>
                    <Program
                      site={site}
                      destination={user ? destination : "/login"}
                    />
                    <CmsSections
                      sections={
                        site.pages.find((page) => page.slug === "home")
                          ?.sections ?? []
                      }
                    />
                  </>
                )
              }
            />
            <Route
              path="/signup"
              element={
                user ? <Navigate to={destination} replace /> : <Signup />
              }
            />
            <Route path="/logout" element={<Logout />} />
            <Route
              path="/account"
              element={user ? <Account /> : <Navigate to="/login" replace />}
            />
            {Object.entries(site.legal).map(([slug, doc]) => (
              <Route
                key={slug}
                path={"/" + slug}
                element={<Legal document={doc} />}
              />
            ))}
            <Route
              path="/dashboard"
              element={
                user?.role === "admin" ? (
                  <Navigate to="/admin" replace />
                ) : (
                  <Protected headings={site.headings}>
                    <Dashboard />
                  </Protected>
                )
              }
            />
            <Route
              path="/teams"
              element={
                <Protected headings={site.headings}>
                  <EntityTable config={entityPages.teams} />
                </Protected>
              }
            />
            <Route
              path="/players"
              element={
                <Protected headings={site.headings}>
                  <EntityTable config={entityPages.players} />
                </Protected>
              }
            />
            <Route
              path="/tournaments"
              element={
                <Protected headings={site.headings}>
                  <Tournaments />
                </Protected>
              }
            />
            <Route
              path="/matches"
              element={
                <Protected headings={site.headings}>
                  <Matches />
                </Protected>
              }
            />
            <Route
              path="/sponsors"
              element={
                <Protected headings={site.headings}>
                  <Sponsors />
                </Protected>
              }
            />
            <Route
              path="/leaderboard"
              element={
                <Protected headings={site.headings}>
                  <Leaderboard />
                </Protected>
              }
            />
            <Route
              path="/queries"
              element={
                <Protected headings={site.headings}>
                  <QueryLab />
                </Protected>
              }
            />
            <Route
              path="/rosters"
              element={
                <Protected headings={site.headings}>
                  <Rosters />
                </Protected>
              }
            />
            <Route
              path="/pages/:slug"
              element={<PublishedPage pages={site.pages} />}
            />
            {DevKit && <Route path="/dev/kit" element={<DevKit />} />}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </AppShell>
  );
}
