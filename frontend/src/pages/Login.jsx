import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ErrorNote } from "../components/Panel";

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(username, password);
    } catch (err) {
      setError(
        `Sign-in failed. Check your username and password. ${err.message}`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mx-auto grid max-w-md place-items-center py-6">
      <div className="w-full max-w-md rounded-lg border border-line bg-surface p-7 sm:p-9">
        <div className="mb-6">
          <h1 className="text-3xl font-bold">Sign in</h1>
          <p className="mt-2 text-sm text-muted">
            Open your esports operations workspace.
          </p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">
              Username or email
            </span>
            <input
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              className="field"
              placeholder="Enter your username or email"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Password</span>
            <input
              autoComplete="current-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              className="field"
              placeholder="Enter your password"
            />
          </label>
          <ErrorNote message={error} />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-3 text-sm font-bold text-button hover:bg-accent-hover disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={15} />
          </button>
        </form>
        <p className="mt-5 text-xs leading-relaxed text-muted">
          Administrators can manage records. Viewers can browse competition
          data.
        </p>
      </div>
    </section>
  );
}
