import { forwardRef } from "react";

export const Panel = forwardRef(function Panel(
  { children, className = "", ...props },
  ref,
) {
  return (
    <section
      ref={ref}
      className={`rounded-md border border-line bg-panel ${className}`}
      {...props}
    >
      {children}
    </section>
  );
});
export function SectionHeading({ eyebrow, title, aside }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <div className="mb-1 text-xs font-semibold text-muted">{eyebrow}</div>
        )}
        <h2 className="text-xl font-semibold">{title}</h2>
      </div>
      {aside}
    </div>
  );
}
export function Loading({ label = "Loading data…" }) {
  return (
    <div className="grid min-h-40 place-items-center text-xs text-muted">
      <span className="animate-pulse">{label}</span>
    </div>
  );
}
export function ErrorNote({ message }) {
  if (!message) return null;
  const adminError = /admin role required/i.test(message);
  const networkError = /network|fetch|connection|offline/i.test(message);
  const safeMessage = adminError
    ? "This action is available to administrators. Sign in with an admin account to continue."
    : `${message} ${networkError ? "Check your connection and try again." : "Review the fields and try again."}`;
  return (
    <div
      role="alert"
      className="my-3 rounded-md border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger-text"
    >
      {safeMessage}
    </div>
  );
}
export function Empty({ message = "No records found." }) {
  return (
    <div className="px-4 py-12 text-center text-[15px] text-muted">
      {message}
    </div>
  );
}
export function Button({ children, className = "", ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-sm bg-accent px-4 py-2.5 text-sm font-bold text-button transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
