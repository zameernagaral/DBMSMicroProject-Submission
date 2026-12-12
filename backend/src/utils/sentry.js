import { randomUUID } from "node:crypto";

function parseSentryDsn(dsn) {
  if (!dsn) return null;
  try {
    const url = new URL(dsn);
    if (url.protocol !== "https:" || !url.username) return null;
    const projectId = url.pathname.replace(/^\/+|\/+$/g, "").split("/").pop();
    if (!projectId || !/^\d+$/.test(projectId)) return null;
    const prefix = url.pathname.replace(/\/+\d+\/?$/, "");
    return {
      endpoint: `${url.origin}${prefix}/api/${projectId}/store/?sentry_key=${encodeURIComponent(url.username)}&sentry_version=7`,
    };
  } catch {
    return null;
  }
}

export function captureBackendException(err, context = {}) {
  const parsed = parseSentryDsn(process.env.SENTRY_DSN);
  if (!parsed) return;
  const payload = {
    event_id: randomUUID().replaceAll("-", ""),
    timestamp: new Date().toISOString(),
    platform: "node",
    level: "error",
    environment: process.env.NODE_ENV || "development",
    exception: {
      values: [
        {
          type: err?.name || "Error",
          value: err?.message || "Unhandled server error",
        },
      ],
    },
    tags: {
      method: context.method || "unknown",
      route: context.path || "unknown",
    },
  };
  void fetch(parsed.endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(2000),
  }).catch(() => {
    /* Non-fatal telemetry hook */
  });
}
