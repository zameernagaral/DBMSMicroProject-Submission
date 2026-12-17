import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "../../components/AppShell";
import {
  SignatureButton,
  SignatureCard,
  SignatureEmptyState,
  SignatureInput,
} from "../../components/signature/components";
import {
  getRosterOverview,
  reviewTransferRequest,
  setRosterLock,
  type RosterOverview,
} from "../../lib/rosters";
import { paletteOverrides } from "../../lib/palette";
import type { Site } from "../Program";
import {
  adminGet,
  adminPost,
  adminPut,
  Collection,
  DataTable,
  shortTime,
  type Row,
} from "./Controls";
import "./admin.css";

const QueryLab = lazy(() => import("../QueryLab"));

const nav = [
  ["Overview", "/admin"],
  ["Content & Theme", "/admin/content"],
  ["Collections", "/admin/collections"],
  ["Rosters", "/admin/rosters"],
  ["SQL Editor", "/admin/sql"],
  ["Users & Privacy", "/admin/users"],
  ["Automations", "/admin/automations"],
  ["System", "/admin/system"],
  ["View Live Site ↗", "/"],
].map(([label, to]) => ({ label, to }));

function useAdminData<T>(path: string, poll = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [version, update] = useState(0);
  useEffect(() => {
    let active = true;
    const load = () =>
      adminGet(path)
        .then((result) => {
          if (active) {
            setData(result);
            setError("");
          }
        })
        .catch((err) => {
          if (active) setError(err.message);
        });
    void load();
    const timer = poll ? setInterval(load, poll) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, poll, version]);
  return { data, error, reload: () => update((value) => value + 1) };
}
const state = (error: string) =>
  error ? <p role="alert">{error}</p> : <p role="status">Loading…</p>;

type Health = {
  database: string;
  latencyMs: number;
  siteCache: string;
  integrations: Record<string, boolean>;
};

const kpiLabels: Record<string, string> = {
  pending_requests: "pending deletion requests",
};
const requestBadge: Record<string, string> = {
  pending: "status-registration",
  approved: "status-completed",
  rejected: "status-cancelled",
  cancelled: "status-planned",
};

function Overview() {
  const { data, error } = useAdminData<{
    totals: Row;
    audit: Row[];
    executions: Row[];
  }>("overview", 10000);
  const health = useAdminData<Health>("system", 10000);
  if (!data) return state(error);
  return (
    <>
      <p className="admin-health">
        {health.data
          ? `Database ${health.data.database} · ${health.data.latencyMs} ms`
          : health.error || "Checking database…"}
      </p>
      <div className="admin-kpis">
        {Object.entries(data.totals).map(([key, value]) => (
          <div className="signature-card" key={key}>
            <strong>{value}</strong>
            <p>{kpiLabels[key] ?? key.replaceAll("_", " ")}</p>
          </div>
        ))}
      </div>
      <div className="admin-bar">
        <Link className="signature-button is-secondary" to="/admin/users">
          Review data deletion requests
        </Link>
      </div>
      <h2>Recent audit activity</h2>
      <DataTable
        fields={["occurred_at", "actor_id", "operation", "target"]}
        rows={data.audit}
        format={{ occurred_at: shortTime }}
      />
      <h2>Recent automation runs</h2>
      <DataTable
        fields={["occurred_at", "event", "status"]}
        rows={data.executions}
        format={{ occurred_at: shortTime }}
      />
    </>
  );
}

const textSettings = [
  ["businessName", "Business name"],
  ["wordmark", "Wordmark"],
  ["businessAddress", "Business address"],
  ["supportEmail", "Support email"],
  ["description", "Footer description"],
] as const;
const heroFields = [
  ["title", "Home Hero headline"],
  ["eyebrow", "Hero eyebrow"],
  ["body", "Hero body"],
  ["action", "Hero button"],
  ["caption", "Bracket caption"],
  ["toggle", "Bracket button"],
] as const;
const palette = [
  ["--bg", "Canvas"],
  ["--surface", "Surface"],
  ["--ink", "Text"],
  ["--muted", "Muted text"],
  ["--line", "Rules"],
  ["--accent", "Accent"],
];
const jsonSettings = [
  "publicNav",
  "userNav",
  "footerLinks",
  "pricing",
  "faqs",
] as const;

function Settings() {
  const { data, error } = useAdminData<Site>("site_settings");
  const [last, setLast] = useState<{ message: string; failed: boolean }>();
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const value = (name: string) => String(values.get(name) ?? "");
    const theme = Object.fromEntries(
      palette.filter(([key]) => value(key)).map(([key]) => [key, value(key)]),
    );
    setBusy(true);
    try {
      if (
        Object.keys(theme).length !==
        Object.keys(paletteOverrides(theme)).length
      )
        throw new Error(
          "Check the hex colors and their contrast against canvas and surface.",
        );
      await adminPut("site_settings", {
        ...Object.fromEntries(
          textSettings.map(([key]) => [
            key,
            key === "businessAddress" ? value(key) || null : value(key),
          ]),
        ),
        ...Object.fromEntries(
          jsonSettings.map((key) => [key, JSON.parse(value(key))]),
        ),
        faqTitle: value("faqTitle"),
        theme,
        maintenance: values.has("maintenance"),
        hero: Object.fromEntries(
          heroFields.map(([key]) => [key, value("hero-" + key)]),
        ),
      });
      setLast({ message: "Site settings saved.", failed: false });
    } catch (err) {
      setLast({ message: (err as Error).message, failed: true });
    } finally {
      setBusy(false);
    }
  }
  if (!data) return state(error);
  return (
    <form className="admin-stack" onSubmit={save}>
      <fieldset className="signature-card admin-stack">
        <legend>Brand and business</legend>
        <div className="admin-grid">
          {textSettings.map(([key, label]) => (
            <SignatureInput
              key={key}
              label={label}
              name={key}
              defaultValue={data[key] ?? ""}
            />
          ))}
        </div>
        <label>
          <input
            type="checkbox"
            name="maintenance"
            defaultChecked={data.maintenance}
          />{" "}
          Show maintenance notice to visitors
        </label>
      </fieldset>
      <fieldset className="signature-card admin-stack">
        <legend>Tournament program</legend>
        <div className="admin-grid">
          {heroFields.map(([key, label]) => (
            <SignatureInput
              key={key}
              label={label}
              name={"hero-" + key}
              defaultValue={data.hero[key]}
              required
            />
          ))}
        </div>
        <SignatureInput
          label="FAQ heading"
          name="faqTitle"
          defaultValue={data.faqTitle}
          required
        />
      </fieldset>
      <fieldset className="signature-card admin-stack">
        <legend>Theme colors</legend>
        <div className="admin-grid">
          {palette.map(([key, label]) => (
            <SignatureInput
              key={key}
              label={label}
              name={key}
              defaultValue={data.theme[key]}
              placeholder="#RRGGBB"
            />
          ))}
        </div>
      </fieldset>
      <details>
        <summary>Navigation, pricing and FAQs</summary>
        <div className="admin-grid">
          {jsonSettings.map((key) => (
            <label key={key}>
              {key}{" "}
              <textarea
                className="field"
                rows={6}
                name={key}
                defaultValue={JSON.stringify(data[key], null, 2)}
              />
            </label>
          ))}
        </div>
      </details>
      <SignatureButton type="submit" disabled={busy}>
        Save site settings
      </SignatureButton>
      {last && <p role={last.failed ? "alert" : "status"}>{last.message}</p>}
    </form>
  );
}

function Content() {
  const [tab, select] = useState("settings");
  return (
    <>
      <label>
        Content workspace{" "}
        <select
          className="field"
          value={tab}
          onChange={(event) => select(event.target.value)}
        >
          <option value="settings">Site settings</option>
          <option value="pages">Pages and SEO</option>
          <option value="sections">Sections and ordering</option>
          <option value="legal_documents">Legal policies</option>
          <option value="media_assets">Media library</option>
        </select>
      </label>
      {tab === "settings" ? <Settings /> : <Collection key={tab} name={tab} />}
    </>
  );
}

function RecordResult() {
  const [outcome, setOutcome] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      [...fields].map(([key, value]) => [key, Number(value)]),
    );
    const { match, ...scores } = values;
    try {
      await adminPost(`matches/${match}/result`, scores);
      setOutcome("Match result recorded.");
    } catch (err) {
      setOutcome((err as Error).message);
    }
  }
  return (
    <details>
      <summary>Record a match result</summary>
      <form className="admin-grid" onSubmit={submit}>
        {[
          ["match", "Match ID"],
          ["team1", "Team 1 ID"],
          ["score1", "Team 1 score"],
          ["team2", "Team 2 ID"],
          ["score2", "Team 2 score"],
        ].map(([name, label]) => (
          <SignatureInput
            key={name}
            name={name}
            label={label}
            type="number"
            required
            min={name.startsWith("score") ? 0 : 1}
          />
        ))}
        <SignatureButton type="submit">Record scores</SignatureButton>
        {outcome && <p role="status">{outcome}</p>}
      </form>
    </details>
  );
}

function Collections() {
  const { data, error } = useAdminData<string[]>("catalog");
  const [name, setName] = useState("teams");
  if (!data) return state(error);
  return (
    <>
      <label>
        Collection{" "}
        <select
          className="field"
          value={name}
          onChange={(event) => setName(event.target.value)}
        >
          {data.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      {name === "matches" && <RecordResult />}
      <Collection key={name} name={name} />
    </>
  );
}

function Users() {
  const { data, error, reload } = useAdminData<Row[]>("data_deletion_requests");
  const [issue, setIssue] = useState("");
  async function advance(row: Row, action: string) {
    if (
      action === "fulfill" &&
      !window.confirm(
        "Permanently delete this account and fulfill the request?",
      )
    )
      return;
    try {
      await adminPost(`data_deletion_requests/${row.user_id}/${action}`);
      setIssue("");
      reload();
    } catch (err) {
      setIssue((err as Error).message);
    }
  }
  return (
    <>
      <h2>Data deletion queue</h2>
      {issue && <p role="alert">{issue}</p>}
      {data ? (
        <DataTable
          rows={data}
          fields={["user_id", "username", "requested_at", "status"]}
          actions={(row) =>
            row.status === "pending" ? (
              <SignatureButton
                variant="secondary"
                onClick={() => advance(row, "approve")}
              >
                Approve
              </SignatureButton>
            ) : row.status === "approved" ? (
              <SignatureButton
                variant="secondary"
                onClick={() => advance(row, "fulfill")}
              >
                Fulfill
              </SignatureButton>
            ) : null
          }
        />
      ) : (
        state(error)
      )}
      <h2>Accounts and roles</h2>
      <Collection name="users" />
    </>
  );
}

function Runs({ id }: { id: string }) {
  const path = `automations/${id}/logs`;
  const { data, error, reload } = useAdminData<Row[]>(path, 3000);
  const [issue, setIssue] = useState("");
  async function retry(row: Row) {
    try {
      await adminPost(path + "/" + row.id + "/retry");
      setIssue("");
      reload();
    } catch (err) {
      setIssue((err as Error).message);
    }
  }
  return (
    <section className="admin-stack">
      <h2>Execution logs · {id}</h2>
      {issue && <p role="alert">{issue}</p>}
      {data ? (
        <DataTable
          rows={data}
          fields={["id", "occurred_at", "event", "status", "detail"]}
          actions={(row) =>
            row.status === "failed" ? (
              <SignatureButton variant="secondary" onClick={() => retry(row)}>
                Retry
              </SignatureButton>
            ) : null
          }
        />
      ) : (
        state(error)
      )}
    </section>
  );
}

function Automations() {
  const [logs, setLogs] = useState<{ id: string; key: number }>();
  const [issue, setIssue] = useState("");
  async function fire(id: string) {
    try {
      await adminPost(`automations/${id}/test`);
      setIssue("");
      setLogs({ id, key: Date.now() });
    } catch (err) {
      setIssue((err as Error).message);
    }
  }
  return (
    <>
      <p>
        Choose a trigger, optional match text, and an action. Cron uses the
        interval in minutes.
      </p>
      {issue && <p role="alert">{issue}</p>}
      <Collection
        name="automations"
        rowActions={(row) => (
          <>
            <SignatureButton
              variant="secondary"
              onClick={() => fire(String(row.id))}
            >
              Test Fire
            </SignatureButton>
            <SignatureButton
              variant="secondary"
              onClick={() => setLogs({ id: String(row.id), key: Date.now() })}
            >
              View logs
            </SignatureButton>
          </>
        )}
      />
      {logs && <Runs key={logs.key} id={logs.id} />}
    </>
  );
}

function System() {
  const { data, error, reload } = useAdminData<Health>("system", 10000);
  const [result, setResult] = useState("");
  async function purge() {
    try {
      await adminPost("system/cache/purge");
      setResult("Site cache purged.");
      reload();
    } catch (err) {
      setResult((err as Error).message);
    }
  }
  if (!data) return state(error);
  return (
    <>
      <p>
        Database {data.database} · {data.latencyMs} ms
      </p>
      <dl>
        {Object.entries(data.integrations).map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value ? "Configured" : "Missing"}</dd>
          </div>
        ))}
      </dl>
      <p>Site cache · {data.siteCache}</p>
      <SignatureButton variant="secondary" onClick={purge}>
        Purge site cache
      </SignatureButton>
      <p role="status">{result}</p>
    </>
  );
}

function RostersAdmin() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [data, setData] = useState<RosterOverview>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [lockReasons, setLockReasons] = useState<Record<number, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [busyKey, setBusyKey] = useState("");

  const load = useCallback(async (filter = statusFilter) => {
    try {
      const overview = await getRosterOverview({ status: filter });
      setData(overview);
      setError("");
      setLockReasons(
        Object.fromEntries(
          overview.tournaments.map((t) => [
            Number(t.tournament_id),
            t.lock_reason ?? "",
          ]),
        ),
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load(statusFilter);
  }, [load, statusFilter]);

  async function toggleLock(tournamentId: number, locked: boolean) {
    setBusyKey(`lock-${tournamentId}`);
    setMessage("");
    setError("");
    const reason = lockReasons[tournamentId] ?? "";
    try {
      await setRosterLock(tournamentId, { locked, lockReason: reason });
      setMessage(locked ? "Tournament roster locked." : "Tournament roster unlocked.");
      await load(statusFilter);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyKey("");
    }
  }

  async function review(
    requestId: number,
    decision: "approved" | "rejected",
  ) {
    setBusyKey(`review-${requestId}`);
    setMessage("");
    setError("");
    const reviewNote = reviewNotes[requestId] ?? "";
    try {
      await reviewTransferRequest(requestId, { decision, reviewNote });
      setMessage(`Transfer request ${decision}.`);
      await load(statusFilter);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyKey("");
    }
  }

  if (!data) return state(error);

  return (
    <>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      <SignatureCard heading="Tournament roster locks">
        {data.tournaments.length > 0 ? (
          <div className="admin-table" tabIndex={0} role="region" aria-label="Tournament locks">
            <table>
              <thead>
                <tr>
                  <th scope="col">Tournament</th>
                  <th scope="col">Status</th>
                  <th scope="col">Window</th>
                  <th scope="col">Lock reason</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.tournaments.map((t) => {
                  const id = Number(t.tournament_id);
                  return (
                    <tr key={id}>
                      <td>{t.name}</td>
                      <td>{t.status}</td>
                      <td>{t.locked ? "Locked" : "Open"}</td>
                      <td>
                        <input
                          className="field"
                          aria-label={`Lock reason for ${t.name}`}
                          value={lockReasons[id] ?? ""}
                          maxLength={240}
                          onChange={(e) =>
                            setLockReasons((prev) => ({
                              ...prev,
                              [id]: e.target.value,
                            }))
                          }
                          placeholder="Optional lock note"
                        />
                      </td>
                      <td>
                        <SignatureButton
                          variant="secondary"
                          disabled={busyKey === `lock-${id}`}
                          onClick={() => void toggleLock(id, !t.locked)}
                        >
                          {t.locked ? "Unlock roster" : "Lock roster"}
                        </SignatureButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <SignatureEmptyState title="No tournaments found">
            Add a tournament in Collections to manage roster locks.
          </SignatureEmptyState>
        )}
      </SignatureCard>

      <SignatureCard heading="Transfer request queue">
        <div className="admin-filter signature-field">
          <label htmlFor="admin-roster-filter">Status filter</label>
          <select
            id="admin-roster-filter"
            className="field"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {data.requests.length > 0 ? (
          <div className="admin-table" tabIndex={0} role="region" aria-label="Transfer requests">
            <table>
              <thead>
                <tr>
                  <th scope="col">Requester</th>
                  <th scope="col">Tournament</th>
                  <th scope="col">Team</th>
                  <th scope="col">Player</th>
                  <th scope="col">Move</th>
                  <th scope="col">Status</th>
                  <th scope="col">Review note</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.requests.map((req) => {
                  const id = Number(req.request_id);
                  return (
                    <tr key={id}>
                      <td>{req.requester_username}</td>
                      <td>{req.tournament_name}</td>
                      <td>{req.team_name}</td>
                      <td>{req.gamer_tag}</td>
                      <td>
                        {req.action === "add"
                          ? `Add (${req.proposed_role})`
                          : "Remove"}
                      </td>
                      <td>
                        <span
                          className={`status-badge ${requestBadge[req.status] ?? "status-planned"}`}
                        >
                          {req.status}
                        </span>
                      </td>
                      <td>
                        {req.status === "pending" ? (
                          <input
                            className="field"
                            aria-label={`Review note for request ${id}`}
                            value={reviewNotes[id] ?? ""}
                            maxLength={280}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({
                                ...prev,
                                [id]: e.target.value,
                              }))
                            }
                            placeholder="Optional decision note"
                          />
                        ) : (
                          req.review_note || "—"
                        )}
                      </td>
                      <td>
                        {req.status === "pending" ? (
                          <div className="admin-bar">
                            <SignatureButton
                              variant="secondary"
                              disabled={busyKey === `review-${id}`}
                              onClick={() => void review(id, "approved")}
                            >
                              Approve
                            </SignatureButton>
                            <SignatureButton
                              variant="secondary"
                              disabled={busyKey === `review-${id}`}
                              onClick={() => void review(id, "rejected")}
                            >
                              Reject
                            </SignatureButton>
                          </div>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <SignatureEmptyState title="No transfer requests in this view">
            Transfer requests submitted by users will appear here for approval
            or rejection.
          </SignatureEmptyState>
        )}
      </SignatureCard>
    </>
  );
}

function Workspace({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="admin-stack">
      <header className="page-heading">
        <h1>{title}</h1>
      </header>
      {children}
    </div>
  );
}
export default function ControlPlane({
  site,
  account,
}: {
  site: Site;
  account: { username: string; signOut: () => void };
}) {
  return (
    <AppShell
      admin
      navItems={nav}
      account={account}
      brand={site.wordmark}
      palette={site.theme}
    >
      <Routes>
        <Route
          path="/admin"
          element={
            <Workspace title="Admin overview">
              <Overview />
            </Workspace>
          }
        />
        <Route
          path="/admin/content"
          element={
            <Workspace title="Content & Theme">
              <Content />
            </Workspace>
          }
        />
        <Route
          path="/admin/collections"
          element={
            <Workspace title="Collections">
              <Collections />
            </Workspace>
          }
        />
        <Route
          path="/admin/rosters"
          element={
            <Workspace title="Roster & Transfers">
              <RostersAdmin />
            </Workspace>
          }
        />
        <Route
          path="/admin/sql"
          element={
            <Workspace title="SQL Editor">
              <Suspense fallback={<p role="status">Loading…</p>}>
                <QueryLab initialTab="editor" />
              </Suspense>
            </Workspace>
          }
        />
        <Route
          path="/admin/users"
          element={
            <Workspace title="Users & Privacy">
              <Users />
            </Workspace>
          }
        />
        <Route
          path="/admin/automations"
          element={
            <Workspace title="Automations">
              <Automations />
            </Workspace>
          }
        />
        <Route
          path="/admin/system"
          element={
            <Workspace title="System">
              <System />
            </Workspace>
          }
        />
        <Route
          path="*"
          element={<Navigate to="/admin/collections" replace />}
        />
      </Routes>
    </AppShell>
  );
}
