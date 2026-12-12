import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { post } from "../lib/api";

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

function readUser(): User | null {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem("arena_user") || "null",
    );
    return isUser(value) ? value : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(readUser);
  const value = useMemo<Auth>(
    () => ({
      user,
      async login(username, password) {
        const data = await post("/auth/login", { username, password });
        if (!isUser(data?.user) || typeof data.token !== "string")
          throw new Error("Invalid sign-in response");
        localStorage.setItem("arena_token", data.token);
        localStorage.setItem("arena_user", JSON.stringify(data.user));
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

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is missing");
  return auth;
}
