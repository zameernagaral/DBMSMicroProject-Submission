import { useState } from "react";
import EntityTable from "../components/EntityTable";
import { entityPages } from "./entities";

export default function Sponsors() {
  const [view, setView] = useState("sponsors");
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">
            {view === "sponsors"
              ? "Sponsor directory"
              : "Sponsorship agreements"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {view === "sponsors"
              ? "Manage partner contacts and websites."
              : "See which partners fund each tournament and for how much."}
          </p>
        </div>
        <div
          role="group"
          aria-label="Sponsor views"
          className="inline-flex rounded-md border border-line bg-surface p-1"
        >
          <button
            type="button"
            aria-pressed={view === "sponsors"}
            onClick={() => setView("sponsors")}
            className={`rounded px-3 py-2 text-sm font-semibold ${view === "sponsors" ? "bg-accent-wash text-accent" : "text-muted"}`}
          >
            Sponsors
          </button>
          <button
            type="button"
            aria-pressed={view === "agreements"}
            onClick={() => setView("agreements")}
            className={`rounded px-3 py-2 text-sm font-semibold ${view === "agreements" ? "bg-accent-wash text-accent" : "text-muted"}`}
          >
            Agreements
          </button>
        </div>
      </div>
      <EntityTable
        key={view}
        config={
          view === "sponsors"
            ? entityPages.sponsors
            : entityPages.tournament_sponsors
        }
      />
    </>
  );
}
