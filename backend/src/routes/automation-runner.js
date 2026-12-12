import { createHmac } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import { transaction } from "../config/transaction.js";

export function isPrivateOrReservedIp(ip) {
  const normalized = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const mappedMatch = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(normalized);
  if (mappedMatch) return isPrivateOrReservedIp(mappedMatch[1]);
  const mappedHexMatch = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(normalized);
  if (mappedHexMatch) {
    const hi = Number.parseInt(mappedHexMatch[1], 16);
    const lo = Number.parseInt(mappedHexMatch[2], 16);
    return isPrivateOrReservedIp(
      `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`,
    );
  }

  const version = isIP(normalized);
  if (version === 4) {
    const parts = normalized.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (normalized.startsWith("ff")) return true;
    return false;
  }
  return true;
}

/**
 * @param {string} rawUrl
 * @param {(hostname: string, options: { all: true }) => Promise<Array<{ address: string }>>} [resolveDns]
 */
export async function assertSafeExternalUrl(rawUrl, resolveDns = lookup) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid destination URL.");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new Error("Delivery requires an HTTPS destination without credentials.");
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Destination host is restricted.");
  }
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Destination IP is restricted.");
    }
    return parsed;
  }
  const addresses = await resolveDns(host, { all: true });
  if (!addresses.length || addresses.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new Error("Destination resolves to a restricted network address.");
  }
  return parsed;
}

export async function enqueue(
  client,
  event,
  { id = null, trigger = event, subject = "", force = false } = {},
) {
  const { rows } = await client.query(
    `
    INSERT INTO automation_logs(automation_id,status,event,detail,action)
    SELECT id,
      CASE WHEN $4 <> '' AND strpos($4,condition)=0 OR $4='' AND condition<>'' THEN 'skipped'
           WHEN action='record' THEN 'recorded' ELSE 'pending' END,
      $1, 'Execution queued', action
    FROM automations WHERE ($2::bigint IS NULL OR id=$2)
      AND ($5 OR (enabled AND trigger=$3))
    RETURNING id,status,event`,
    [event, id, trigger, subject, force],
  );
  return rows;
}

const signature = (body) =>
  createHmac("sha256", process.env.WEBHOOK_SIGNING_SECRET)
    .update(body)
    .digest("hex");

async function deliver(job) {
  let endpoint;
  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": String(job.id),
  };
  const message = {
    executionId: job.id,
    event: job.event,
    automationId: job.automation_id,
  };
  if (job.action === "email") {
    const {
      AUTOMATION_MAIL_URL,
      AUTOMATION_MAIL_TOKEN,
      AUTOMATION_MAIL_TO,
      AUTOMATION_PUBLIC_ORIGIN,
    } = process.env;
    if (
      ![
        AUTOMATION_MAIL_URL,
        AUTOMATION_MAIL_TOKEN,
        AUTOMATION_MAIL_TO,
        AUTOMATION_PUBLIC_ORIGIN,
      ].every(Boolean)
    )
      throw new Error("Email relay is missing configuration.");
    const subscribed = await pool.query(
      "SELECT 1 FROM automation_unsubscribes WHERE email=$1",
      [AUTOMATION_MAIL_TO],
    );
    if (subscribed.rowCount) return "Recipient unsubscribed";
    endpoint = new URL(AUTOMATION_MAIL_URL);
    const url = new URL(
      "/api/v1/automation-unsubscribe",
      AUTOMATION_PUBLIC_ORIGIN,
    );
    if (url.protocol !== "https:")
      throw new Error("Email unsubscribe requires an HTTPS public origin.");
    url.searchParams.set(
      "token",
      jwt.sign({ email: AUTOMATION_MAIL_TO }, process.env.AUTH_SECRET, {
        audience: "arena-automation-unsubscribe",
      }),
    );
    Object.assign(message, {
      to: AUTOMATION_MAIL_TO,
      subject: "Arena Control automation",
      text: `Event: ${job.event}\nUnsubscribe: ${url.href}`,
      headers: {
        "List-Unsubscribe": `<${url.href}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    headers.Authorization = "Bearer " + AUTOMATION_MAIL_TOKEN;
  } else {
    if (!process.env.AUTOMATION_WEBHOOK_URL)
      throw new Error("Webhook destination is missing configuration.");
    endpoint = new URL(process.env.AUTOMATION_WEBHOOK_URL);
  }
  await assertSafeExternalUrl(endpoint.href);
  const body = JSON.stringify(message);
  headers["X-Arena-Signature"] = "sha256=" + signature(body);
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    throw new Error("Delivery connection failed.");
  }
  await response.body?.cancel();
  if (!response.ok)
    throw new Error("Delivery rejected with HTTP " + response.status);
  return "Delivered";
}

export async function runAutomations() {
  await transaction(async (client) => {
    const { rows } = await client.query(`
      UPDATE automations SET next_run_at=now()+interval_minutes * interval '1 minute'
      WHERE id IN (SELECT id FROM automations WHERE enabled AND trigger='cron' AND next_run_at<=now()
        ORDER BY next_run_at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING id`);
    for (const { id } of rows)
      await enqueue(client, "cron", { id, subject: "cron" });
  });
  await transaction(async (client) => {
    const {
      rows: [job],
    } = await client.query(`
      SELECT l.id,l.event,l.automation_id,l.action FROM automation_logs l
      WHERE l.status='pending' ORDER BY l.id LIMIT 1 FOR UPDATE OF l SKIP LOCKED`);
    if (!job) return;
    let status = "sent";
    let detail;
    try {
      detail = await deliver(job);
      if (detail === "Recipient unsubscribed") status = "skipped";
    } catch (error) {
      status = "failed";
      detail =
        error instanceof TypeError
          ? "Delivery configuration is invalid."
          : error.message;
    }
    await client.query(
      "UPDATE automation_logs SET status=$1, detail=$2 WHERE id=$3",
      [status, detail, job.id],
    );
  });
}

export function unsubscribeEmail(token) {
  const { email } = jwt.verify(token, process.env.AUTH_SECRET, {
    audience: "arena-automation-unsubscribe",
  });
  return email;
}
