import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "../../components/AppShell";
import {
  SignatureButton,
  SignatureInput,
} from "../../components/signature/components";
import { paletteOverrides } from "../../lib/palette";
import type { Site } from "../Program";
import {
  adminGet,
  adminPost,
  adminPut,
  Collection,
  DataTable,
  type Row,
} from "./Controls";
import "./admin.css";

const nav = [
  ["Overview", "/admin"],
  ["Content & Theme", "/admin/content"],
  ["Collections", "/admin/collections"],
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
            <p>{key.replaceAll("_", " ")}</p>
          </div>
        ))}
      </div>
      <Link className="signature-button is-secondary" to="/admin/users">
        Review data deletion requests
      </Link>
      <h2>Recent audit activity</h2>
      <DataTable
        fields={["occurred_at", "actor_id", "operation", "target"]}
        rows={data.audit}
      />
      <h2>Recent automation runs</h2>
      <DataTable
        fields={["occurred_at", "automation_id", "event", "status"]}
        rows={data.executions}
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
