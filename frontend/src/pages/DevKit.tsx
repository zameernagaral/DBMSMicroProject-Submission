import { useState } from "react";
import { BracketSheet } from "../components/signature/BracketSheet";
import {
  CookieConsentBanner,
  SignatureButton,
  SignatureCard,
  SignatureEmptyState,
  SignatureInput,
  SignatureTabs,
} from "../components/signature/components";

export default function DevKit() {
  const [saved, setSaved] = useState("");

  return (
    <div className="dev-kit">
      <section className="kit-hero">
        <div>
          <h1>Tournament program</h1>
          <p>
            Review the shared navigation, bracket, and controls for Arena
            Control.
          </p>
          <a href="#kit-controls">Explore the components</a>
        </div>
        <BracketSheet />
      </section>
      <div id="kit-controls" className="kit-grid">
        <SignatureCard heading="Fixture settings">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get("fixture");
              if (typeof value === "string") setSaved(value);
            }}
          >
            <SignatureInput
              label="Fixture name"
              name="fixture"
              required
              hint="Use the name players will see."
              defaultValue="Grand final"
            />
            <SignatureButton type="submit">Save fixture</SignatureButton>
            <p role="status">{saved && `Saved ${saved}.`}</p>
          </form>
        </SignatureCard>
        <SignatureCard heading="Match schedule">
          <SignatureTabs
            label="Match schedule"
            items={[
              {
                label: "Fixtures",
                content: <p>Grand final · Saturday, 6:00 PM</p>,
              },
              {
                label: "Results",
                content: (
                  <SignatureEmptyState title="No results yet">
                    Scores appear here after a result is recorded.
                  </SignatureEmptyState>
                ),
              },
            ]}
          />
          <code>SELECT * FROM Matches</code>
        </SignatureCard>
      </div>
      <CookieConsentBanner />
    </div>
  );
}
