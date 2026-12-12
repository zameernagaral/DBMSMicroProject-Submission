import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { LoadingSkeleton } from "../components/RouteStates";
import { get, post } from "../lib/api";

type User = { username: string; role: "admin" | "viewer" };
type Auth = {
  user: User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
};
const AuthContext = createContext<Auth | null>(null);

function isUser(value: unknown): value is User {
  if (!value || typeof value !== "object") return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user.username === "string" &&
    (user.role === "admin" || user.role === "viewer")
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(() =>
    Boolean(localStorage.getItem("arena_token")),
  );
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!localStorage.getItem("arena_token")) return;
    let active = true;
    get("/auth/me")
      .then((data) => {
        if (active && isUser(data.user)) setUser(data.user);
      })
      .catch(() => {
        if (active && localStorage.getItem("arena_token")) setUnavailable(true);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const value = useMemo<Auth>(
    () => ({
      user,
      async login(username, password) {
        const data = await post("/auth/login", { username, password });
        if (!isUser(data?.user) || typeof data.token !== "string")
          throw new Error("Invalid sign-in response");
        localStorage.setItem("arena_token", data.token);
        setUser(data.user);
      },
      logout() {
        localStorage.removeItem("arena_token");
        localStorage.removeItem("arena_user");
        setUser(null);
      },
    }),
    [user],
  );

  useEffect(() => {
    const logout = value.logout;
    window.addEventListener("arena:unauthorized", logout);
    return () => window.removeEventListener("arena:unauthorized", logout);
  }, [value]);

  if (checking) return <LoadingSkeleton />;
  if (unavailable)
    return (
      <main className="reading">
        <h1>Session unavailable</h1>
        <button onClick={() => location.reload()}>Retry</button>
      </main>
    );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is missing");
  return auth;
}
