import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Activity } from "lucide-react";
import { api } from "../lib/api";

export default function Layout({ children, headings }) {
  const location = useLocation();
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    api("/health")
      .then(() => setConnected(true))
      .catch(() => setConnected(false));
  }, []);
  const [title, subtitle] = headings[location.pathname.replace(/^\/admin(?=\/)/, "")];
  return (
    <>
        <header className="page-heading">
          <div>
            <h1>{title}</h1>
            <p className="mt-1 text-sm text-muted">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2 rounded-sm border border-line bg-panel px-3 py-2 text-xs text-muted">
            <Activity
              size={13}
              className={connected ? "text-win" : "text-loss"}
            />{" "}
            {connected ? "API connected" : "API offline"}
          </div>
        </header>
        {children}
    </>
  );
}
