import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import pool from "../config/db.js";
import { transaction, httpError } from "../config/transaction.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import {
  resource,
  domainNames,
  changes,
  settingsSchema,
  input,
} from "./admin-resources.js";
import { enqueue } from "./automation-runner.js";

const router = Router();
const wrap = (fn) => (req, res, next) =>
  Promise.resolve()
    .then(() => fn(req, res))
    .catch(next);
const actor = (req) => req.user.userId;
async function assertAdmin(client, req, lock = false) {
  const result = await client.query(
    "SELECT 1 FROM users WHERE user_id=$1 AND role='admin'" +
      (lock ? " FOR SHARE" : ""),
    [actor(req)],
  );
  if (!result.rowCount) throw httpError(403, "Admin role required.");
}
router.use(authenticate, requireAdmin, (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
// The initial role lookup covers reads. Mutations recheck under the transaction lock.
function mutate(method, path, work) {
  router[method](
    path,
    wrap(async (req, res) => {
      const data = await transaction(async (client) => {
        await client.query("SELECT pg_advisory_xact_lock(63122526)");
        await assertAdmin(client, req, true);
        await client.query("SELECT set_config('arena.user_id',$1,true)", [
          String(actor(req)),
        ]);
        const result = await work(req, client);
        await client.query(
          "INSERT INTO admin_audit(actor_id,operation,target) VALUES ($1,$2,$3)",
          [
            actor(req),
            method.toUpperCase(),
            req.path + (result?.id ? "#" + result.id : ""),
          ],
        );
        return result ?? { ok: true };
      });
      res.status(method === "post" ? 201 : 200).json(data);
    }),
  );
}
const rows = async (sql, params) => (await pool.query(sql, params)).rows;
const read = (path, fn) =>
  router.get(
    path,
    wrap(async (req, res) => res.json(await fn(req))),
  );
const expectRow = (result) => {
  if (!result.rowCount) throw httpError(404, "Record not found.");
  return result.rows[0];
};
read("/system", async () => {
  const start = performance.now();
  await pool.query("SELECT 1");
  return {
    database: "connected",
    latencyMs: Math.round(performance.now() - start),
    integrations: {
      webhook: Boolean(process.env.AUTOMATION_WEBHOOK_URL),
      email: [
        "AUTOMATION_MAIL_URL",
        "AUTOMATION_MAIL_TOKEN",
        "AUTOMATION_MAIL_TO",
        "AUTOMATION_PUBLIC_ORIGIN",
      ].every((key) => Boolean(process.env[key])),
    },
    siteCache: "revision checked on every request",
  };
});
mutate("post", "/system/cache/purge", async (_req, client) => {
  const {
    rows: [result],
  } = await client.query(
    "UPDATE site_revision SET revision=revision+1 WHERE id RETURNING revision",
  );
  return { revision: result.revision };
});
read("/overview", async () => {
  const [[totals], audit, executions] = await Promise.all([
    rows(`SELECT (SELECT count(*) FROM users) AS accounts,(SELECT count(*) FROM tournaments) AS tournaments,
      (SELECT count(*) FROM data_deletion_requests WHERE status='pending') AS pending_requests,
      (SELECT count(*) FROM automations WHERE enabled) AS active_automations`),
    rows("SELECT * FROM admin_audit ORDER BY id DESC LIMIT 8"),
    rows("SELECT * FROM automation_logs ORDER BY id DESC LIMIT 8"),
  ]);
  return { totals, audit, executions };
});
read(
  "/site_settings",
  async () =>
    (await rows("SELECT settings FROM site_settings WHERE id"))[0].settings,
);
mutate("put", "/site_settings", async (req, client) => {
  const patch = input(settingsSchema, req.body);
  await client.query(
    "UPDATE site_settings SET settings=settings || $1 WHERE id",
    [patch],
  );
  await enqueue(client, "content.saved", { subject: "site_settings" });
});
read("/data_deletion_requests", () =>
  rows(`SELECT r.*,u.username FROM data_deletion_requests r LEFT JOIN users u USING(user_id)
  ORDER BY r.requested_at DESC LIMIT 200`),
);
mutate("post", "/data_deletion_requests/:id/:action", async (req, client) => {
  const { id, action } = req.params;
  if (action === "approve")
    return expectRow(
      await client.query(
        "UPDATE data_deletion_requests SET status='approved' WHERE user_id=$1 AND status='pending' RETURNING user_id",
        [id],
      ),
    );
  if (action !== "fulfill") throw httpError(400, "Choose approve or fulfill.");
  const {
    rows: [user],
  } = await client.query("SELECT role FROM users WHERE user_id=$1 FOR UPDATE", [
    id,
  ]);
  if (user?.role === "admin")
    throw httpError(
      409,
      "Transfer admin access and demote this account before fulfillment.",
    );
  expectRow(
    await client.query(
      `UPDATE data_deletion_requests SET status='fulfilled',fulfilled_at=now()
    WHERE user_id=$1 AND status='approved' RETURNING user_id`,
      [id],
    ),
  );
  await client.query("DELETE FROM query_log WHERE user_id=$1", [id]);
  await client.query("DELETE FROM users WHERE user_id=$1", [id]);
  await client.query(
    "UPDATE audit_log SET old_values=NULL WHERE lower(entity_name)='users' AND entity_id=$1",
    [id],
  );
  await enqueue(client, "privacy.fulfilled", { subject: "account" });
});
read("/catalog", () => domainNames);
read("/automations/:id/logs", (req) =>
  rows(
    "SELECT * FROM automation_logs WHERE automation_id=$1 ORDER BY id DESC LIMIT 50",
    [req.params.id],
  ),
);
mutate("post", "/automations/:id/test", async (req, client) => {
  const [run] = await enqueue(client, "test", {
    id: req.params.id,
    force: true,
    subject: String(req.body?.subject ?? "").slice(0, 200),
  });
  if (!run) throw httpError(404, "Automation not found.");
  return run;
});
mutate("post", "/automations/:id/logs/:logId/retry", async (req, client) => {
  expectRow(
    await client.query(
      "SELECT id FROM automation_logs WHERE id=$1 AND automation_id=$2 AND status='failed'",
      [req.params.logId, req.params.id],
    ),
  );
  return (
    await enqueue(client, "retry", {
      id: req.params.id,
      force: true,
      subject: "retry",
    })
  )[0];
});

function listQuery(req, model, limit) {
  const filter = typeof req.query.filter === "string" ? req.query.filter : "";
  if (filter && !model.fields.includes(filter))
    throw httpError(400, "Unknown filter field.");
  const values = [
    String(req.query.search ?? "").slice(0, 150),
    req.query.cursor || null,
  ];
  const selection = model.fields.join(",");
  const projection = model.keys
    ? model.identity + " AS record_key," + model.fields.slice(1).join(",")
    : selection;
  const conditions = [
    `($2::text IS NULL OR ${model.key} > $2::${model.key === "slug" || model.keys ? "text" : "bigint"})`,
    `strpos(lower(concat_ws(' ',${selection})),lower($1))>0 OR $1=''`,
  ];
  if (filter) {
    values.push(String(req.query.value ?? "").slice(0, 150));
    conditions.push(`${filter}::text = $3`);
  }
  return rows(
    `SELECT ${selection} FROM (SELECT ${projection} FROM ${model.name}) AS records WHERE ${conditions.map((x) => "(" + x + ")").join(" AND ")}
    ORDER BY ${model.key} LIMIT ${limit}`,
    values,
  );
}
router.get(
  "/:name/export",
  wrap(async (req, res) => {
    const model = resource(req.params.name);
    const items = await listQuery(req, model, 10001);
    if (items.length > 10000)
      throw httpError(
        400,
        "Filter the collection to 10,000 rows before exporting.",
      );
    const csv = (value) => {
      const string = String(value ?? "");
      return (
        '"' +
        (/^[\s]*[=+@-]|^[\t\r\n]/.test(string) ? "'" : "") +
        string.replaceAll('"', '""') +
        '"'
      );
    };
    const body = [
      model.fields,
      ...items.map((item) => model.fields.map((field) => item[field])),
    ]
      .map((row) => row.map(csv).join(","))
      .join("\r\n");
    res
      .attachment(model.name + ".csv")
      .type("text/csv")
      .send(body);
  }),
);
read("/:name", async (req) => {
  const model = resource(req.params.name);
  const items = await listQuery(req, model, 31);
  return {
    items: items.slice(0, 30),
    fields: model.fields,
    cursor: items.length > 30 ? items[29][model.key] : null,
  };
});

function media(body, create) {
  const data = input(
    z
      .strictObject({
        name: z.string().min(1).max(150),
        alt: z.string().trim().min(1).max(300),
        upload: z.string().max(700000),
      })
      .partial(),
    body,
  );
  if (data.upload) {
    const match =
      /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
        data.upload,
      );
    if (!match) throw httpError(400, "Upload a PNG, JPEG, or WebP image.");
    const bytes = Buffer.from(match[2], "base64");
    const valid = {
      png: bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
      jpeg: bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")),
      webp:
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP",
    };
    if (!valid[match[1]] || bytes.length > 524288)
      throw httpError(400, "Invalid image or larger than 512 KiB.");
    data.mime = "image/" + match[1];
    data.bytes = bytes;
  } else if (create) throw httpError(400, "Select an image to upload.");
  delete data.upload;
  return data;
}
async function userChange(body, create) {
  const data = input(
    z
      .strictObject({
        username: z.string().trim().min(1).max(60),
        email: z.email().max(191),
        role: z.enum(["viewer", "admin"]),
        password: z
          .string()
          .min(12)
          .refine((s) => Buffer.byteLength(s) <= 72),
      })
      .partial(),
    body,
  );
  if (create && !data.password) throw httpError(400, "Password required.");
  if (data.password) data.password_hash = await bcrypt.hash(data.password, 12);
  if (data.email) data.email = data.email.toLowerCase();
  delete data.password;
  return data;
}
async function persist(req, client, create) {
  const model = resource(req.params.name);
  const { name, key, identity } = model;
  if (name === "match_results")
    throw httpError(
      409,
      "Record match scores together through the match result workflow.",
    );
  const id = req.params.id;
  if (
    name === "users" &&
    String(actor(req)) === id &&
    req.body?.role === "viewer"
  )
    throw httpError(409, "You cannot demote yourself.");
  if (name === "pages" && id && "slug" in req.body)
    throw httpError(400, "Page slug is immutable.");
  const data =
    name === "media_assets"
      ? media(req.body, create)
      : name === "users"
        ? await userChange(req.body, create)
        : changes(model, req.body, create);
  const entries = Object.entries(data);
  if (!entries.length) throw httpError(400, "Supply at least one field.");
  const values = entries.map(([, value]) => value);
  const params = entries.map((_, i) => "$" + (i + 1));
  const sql = create
    ? `INSERT INTO ${name} (${Object.keys(data).join(",")}) VALUES (${params.join(",")})`
    : `UPDATE ${name} SET ${entries.map(([field], i) => field + "=" + params[i]).join(",")} WHERE ${identity}=$${values.push(id)}`;
  const result = expectRow(
    await client.query(
      sql +
        ` RETURNING ${model.keys ? identity + " AS record_key," + model.fields.slice(1).join(",") : model.fields.join(",")}`,
      values,
    ),
  );
  if (["pages", "sections", "legal_documents", "media_assets"].includes(name))
    await enqueue(client, "content.saved", { subject: name });
  return { ...result, id: result[key] };
}
mutate("post", "/matches/:id/result", async (req, client) => {
  const score = z.number().int().min(0).max(2147483647);
  const team = z.number().int().positive();
  const { team1, score1, team2, score2 } = input(
    z.strictObject({ team1: team, score1: score, team2: team, score2: score }),
    req.body,
  );
  await client.query("CALL sp_record_result($1,$2,$3,$4,$5)", [
    req.params.id,
    team1,
    score1,
    team2,
    score2,
  ]);
});
mutate("post", "/:name", (req, client) => persist(req, client, true));
mutate("put", "/:name/:id", (req, client) => persist(req, client, false));
async function remove(req, client, ids) {
  const { name, identity } = resource(req.params.name);
  if (name === "match_results")
    throw httpError(
      409,
      "Completed match results cannot be deleted from this collection.",
    );
  if (name === "users" && ids.map(String).includes(String(actor(req))))
    throw httpError(409, "You cannot delete yourself.");
  const guard = name === "pages" ? " AND slug<>'home'" : "";
  const { rowCount } = await client.query(
    `DELETE FROM ${name} WHERE ${identity}=ANY($1)${guard}`,
    [ids],
  );
  if (rowCount !== ids.length)
    throw httpError(409, "Some records are missing or protected.");
  if (["pages", "sections", "legal_documents", "media_assets"].includes(name))
    await enqueue(client, "content.saved", { subject: name });
  return { count: rowCount };
}
mutate("post", "/:name/bulk-delete", (req, client) =>
  remove(req, client, [
    ...new Set(
      input(
        z
          .array(z.union([z.string().max(80), z.number().int().positive()]))
          .min(1)
          .max(100),
        req.body?.ids,
      ),
    ),
  ]),
);
mutate("delete", "/:name/:id", (req, client) =>
  remove(req, client, [req.params.id]),
);
export default router;
