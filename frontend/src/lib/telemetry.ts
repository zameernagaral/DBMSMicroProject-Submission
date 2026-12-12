function parseBrowserDsn(dsn: string | undefined): string | null {
  if (!dsn) return null;
  try {
    const url = new URL(dsn);
    if (url.protocol !== "https:" || !url.username) return null;
    const projectId = url.pathname.replace(/^\/+|\/+$/g, "").split("/").pop();
    if (!projectId || !/^\d+$/.test(projectId)) return null;
    const prefix = url.pathname.replace(/\/+\d+\/?$/, "");
    return `${url.origin}${prefix}/api/${projectId}/store/?sentry_key=${encodeURIComponent(url.username)}&sentry_version=7`;
  } catch {
    return null;
  }
}

export function captureClientException(
  error: unknown,
  componentStack?: string | null,
): void {
  const endpoint = parseBrowserDsn(import.meta.env.VITE_SENTRY_DSN);
  if (!endpoint) return;
  const err = error instanceof Error ? error : new Error(String(error));
  const payload = {
    timestamp: new Date().toISOString(),
    platform: "javascript",
    level: "error",
    exception: {
      values: [{ type: err.name, value: err.message }],
    },
    extra: componentStack ? { componentStack: componentStack.slice(0, 1000) } : undefined,
  };
  void fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {
    /* Non-fatal telemetry hook */
  });
}
