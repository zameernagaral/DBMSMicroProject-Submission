import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { API_URL, del, get, post, put } from "../../lib/api";
import { SignatureButton } from "../../components/signature/components";

export const adminGet = (path: string) => get("/v1/admin/" + path);
export const adminPost = (path: string, data: unknown = {}) =>
  post("/v1/admin/" + path, data);
export const adminPut = (path: string, data: unknown) =>
  put("/v1/admin/" + path, data);
export const adminDelete = (path: string) => del("/v1/admin/" + path);
export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export const shortTime = (value: Cell) =>
  value
    ? new Date(String(value)).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export function DataTable({
  fields,
  rows,
  actions,
  format,
}: {
  fields: string[];
  rows: Row[];
  actions?: (row: Row) => ReactNode;
  format?: Record<string, (value: Cell) => ReactNode>;
}) {
  if (!rows.length) return <p>No records found.</p>;
  return (
    <div
      className="admin-table"
      tabIndex={0}
      role="region"
      aria-label="Scrollable records"
    >
      <table>
        <thead>
          <tr>
            {fields.map((field) => (
              <th key={field} scope="col">
                {field.replaceAll("_", " ")}
              </th>
            ))}
            {actions && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {fields.map((field) => (
                <td key={field}>
                  {format?.[field]
                    ? format[field](row[field])
                    : String(row[field] ?? "")}
                </td>
              ))}
              {actions && <td>{actions(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const booleanFields = ["published", "visible", "enabled"];
const numericFields =
  /^(?:.*_id|position|capacity|points|placement|amount|prize_pool|round_number|match_number|slot_number|seed_number|interval_minutes)$/;
const options: Record<string, string[]> = {
  trigger: [
    "manual",
    "cron",
    "content.saved",
    "privacy.fulfilled",
    "roster.requested",
    "roster.resolved",
    "roster.lock_changed",
  ],
  action: ["record", "webhook", "email"],
};
const defaults: Record<string, Cell> = {
  position: 0,
  visible: true,
  published: false,
  enabled: false,
  interval_minutes: 60,
  trigger: "manual",
  action: "record",
  role: "viewer",
};
const label = (field: string) => field.replaceAll("_", " ");

function Editor({
  name,
  fields,
  row,
  onClose,
  onSave,
}: {
  name: string;
  fields: string[];
  row: Row | null;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = Object.fromEntries(
      fields
        .map((field) => {
          const value = String(data.get(field) ?? "");
          return [
            field,
            booleanFields.includes(field)
              ? data.has(field)
              : numericFields.test(field)
                ? value === ""
                  ? null
                  : Number(value)
                : ["cta_label", "cta_path"].includes(field) && !value
                  ? null
                  : value,
          ];
        })
        .filter(([field, value]) => !(field === "password" && !value)),
    );
    if (upload) body.upload = upload;
    setBusy(true);
    setError("");
    try {
      await onSave(body);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="admin-drawer"
      onCancel={onClose}
      aria-labelledby="admin-edit-title"
    >
      <h2 id="admin-edit-title">{row ? "Edit record" : "Add record"}</h2>
      <form onSubmit={save} className="admin-stack">
        {fields.map((field) => {
          const value = String(row?.[field] ?? defaults[field] ?? "");
          const choices =
            field === "role" && name === "users"
              ? ["viewer", "admin"]
              : field === "slug" && name === "legal_documents"
                ? ["privacy", "terms", "cookies", "refund"]
                : options[field];
          return (
            <label key={field}>
              {label(field)}
              {booleanFields.includes(field) ? (
                <input
                  type="checkbox"
                  name={field}
                  defaultChecked={value === "true"}
                />
              ) : choices ? (
                <select className="field" name={field} defaultValue={value}>
                  {choices.map((choice) => (
                    <option key={choice}>{choice}</option>
                  ))}
                </select>
              ) : field === "body" ? (
                <textarea
                  className="field"
                  name={field}
                  defaultValue={value}
                  rows={6}
                />
              ) : (
                <input
                  className="field"
                  name={field}
                  defaultValue={value}
                  type={
                    numericFields.test(field)
                      ? "number"
                      : field === "password"
                        ? "password"
                        : "text"
                  }
                  step={
                    ["amount", "prize_pool"].includes(field)
                      ? "0.01"
                      : undefined
                  }
                />
              )}
            </label>
          );
        })}
        {name === "media_assets" && (
          <label>
            Image file{" "}
            <input
              type="file"
              required={!row}
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                setUpload("");
                if (!file) return;
                if (file.size > 524288) {
                  setError("Choose an image no larger than 512 KiB.");
                  return;
                }
                setError("");
                const reader = new FileReader();
                reader.onload = () => setUpload(String(reader.result));
                reader.readAsDataURL(file);
              }}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="signature-actions">
          <SignatureButton
            disabled={busy || (!row && name === "media_assets" && !upload)}
            type="submit"
          >
            Save record
          </SignatureButton>
          <SignatureButton variant="secondary" onClick={onClose}>
            Cancel
          </SignatureButton>
        </div>
      </form>
    </dialog>
  );
}

export function Collection({
  name,
  rowActions,
}: {
  name: string;
  rowActions?: (row: Row, reload: () => void) => ReactNode;
}) {
  const [list, setList] = useState<{
    fields: string[];
    items: Row[];
    cursor: Cell;
  }>();
  const [criteria, setCriteria] = useState("");
  const [cursor, setCursor] = useState<Cell>(null);
  const [version, update] = useState(0);
  const [error, setError] = useState("");
  const [editor, edit] = useState<Row | null | undefined>(undefined);
  const [selected, select] = useState<Cell[]>([]);
  const reload = () => update((value) => value + 1);
  useEffect(() => {
    let active = true;
    adminGet(
      name +
        "?" +
        criteria +
        (cursor ? "&cursor=" + encodeURIComponent(String(cursor)) : ""),
    )
      .then((result) => {
        if (active) {
          setList(result);
          select([]);
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [name, criteria, cursor, version]);
  async function remove(ids: Cell[]) {
    if (!window.confirm("Delete the selected records?")) return;
    try {
      await adminPost(name + "/bulk-delete", { ids });
      reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function exportCsv() {
    try {
      const response = await fetch(
        API_URL + "/v1/admin/" + name + "/export?" + criteria,
        {
          headers: {
            Authorization: "Bearer " + localStorage.getItem("arena_token"),
          },
        },
      );
      if (!response.ok)
        throw new Error("Export failed (" + response.status + ").");
      const href = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = href;
      link.download = name + ".csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  if (!list)
    return error ? (
      <p role="alert">{error}</p>
    ) : (
      <p role="status">Loading records…</p>
    );
  const [key, ...fields] = list.fields;
  const compoundKeys: Record<string, string[]> = {
    tournament_teams: ["tournament_id", "team_id"],
    match_teams: ["match_id", "team_id"],
    tournament_sponsors: ["tournament_id", "sponsor_id"],
  };
  const createFields = name === "legal_documents" ? list.fields : fields;
  const editorFields = (editor ? fields : createFields).filter(
    (field) =>
      !["created_at", "mime"].includes(field) &&
      (!editor || !compoundKeys[name]?.includes(field)),
  );
  const readOnly = name === "match_results";
  return (
    <div className="admin-stack">
      <form
        className="admin-bar"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const params = new URLSearchParams();
          for (const [key, value] of data) params.set(key, String(value));
          setCursor(null);
          setCriteria(params.toString());
        }}
      >
        <label>
          Search <input className="field" name="search" />
        </label>
        <label>
          Filter field{" "}
          <select className="field" name="filter">
            <option value="">Any field</option>
            {list.fields.map((field) => (
              <option key={field} value={field}>
                {label(field)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Filter value <input className="field" name="value" />
        </label>
        <SignatureButton variant="secondary" type="submit">
          Apply filters
        </SignatureButton>
      </form>
      <div className="admin-bar">
        <SignatureButton disabled={readOnly} onClick={() => edit(null)}>
          Add record
        </SignatureButton>
        <SignatureButton variant="secondary" onClick={exportCsv}>
          Export CSV
        </SignatureButton>
        <SignatureButton
          variant="secondary"
          disabled={readOnly || !selected.length}
          onClick={() => remove(selected)}
        >
          Delete selected ({selected.length})
        </SignatureButton>
      </div>
      {error && <p role="alert">{error}</p>}
      <DataTable
        fields={list.fields}
        rows={list.items}
        actions={(row) => (
          <div className="admin-bar">
            <label>
              <input
                type="checkbox"
                checked={selected.includes(row[key])}
                onChange={(event) =>
                  select(
                    event.target.checked
                      ? [...selected, row[key]]
                      : selected.filter((value) => value !== row[key]),
                  )
                }
              />{" "}
              Select {row[key]}
            </label>
            <SignatureButton
              disabled={readOnly}
              variant="secondary"
              onClick={() => edit(row)}
            >
              Edit
            </SignatureButton>
            {rowActions?.(row, reload)}
          </div>
        )}
      />
      <div className="admin-bar">
        {cursor && (
          <SignatureButton variant="secondary" onClick={() => setCursor(null)}>
            First page
          </SignatureButton>
        )}
        {list.cursor && (
          <SignatureButton
            variant="secondary"
            onClick={() => setCursor(list.cursor)}
          >
            Next page
          </SignatureButton>
        )}
      </div>
      {editor !== undefined && (
        <Editor
          name={name}
          fields={
            name === "users" ? [...editorFields, "password"] : editorFields
          }
          row={editor}
          onClose={() => edit(undefined)}
          onSave={async (body) => {
            if (editor) await adminPut(name + "/" + editor[key], body);
            else await adminPost(name, body);
            edit(undefined);
            reload();
          }}
        />
      )}
    </div>
  );
}
