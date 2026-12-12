import { Link } from "react-router-dom";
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
    <section className="reading auth-form">
      <h1>Sign in</h1>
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
          />
        </label>
        <ErrorNote message={error} />
        <button
          type="submit"
          disabled={busy}
          data-vql="primary-button"
          className="signature-button is-primary inline-flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-3 text-sm font-bold text-button hover:bg-accent-hover disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Sign in"}
          <ArrowRight size={15} />
        </button>
      </form>
      <p className="mt-5 text-xs leading-relaxed text-muted">
        <Link to="/signup" className="underline">
          Create a viewer account
        </Link>
      </p>
    </section>
  );
}
