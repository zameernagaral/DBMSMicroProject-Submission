import { useState } from "react";
import { SignatureButton } from "./components";

export function BracketSheet() {
  const [tracing, setTracing] = useState(false);

  return (
    <figure className="bracket-sheet" data-tracing={tracing}>
      <svg viewBox="0 0 352 182" aria-hidden="true" focusable="false">
        <path
          className="bracket-rules"
          d="M12 63h132v39h196M12 141h132v-39M12 5h328M12 176h328"
        />
        <path className="bracket-trace" d="M12 63h132v39h196" />
        <g className="bracket-labels">
          <text x="12" y="48">
            SEED 01
          </text>
          <text x="12" y="126">
            SEED 02
          </text>
          <text x="340" y="87" textAnchor="end">
            FINAL
          </text>
        </g>
      </svg>
      <figcaption>
        <span>Sample tournament bracket</span>
        <SignatureButton
          variant="secondary"
          aria-pressed={tracing}
          onClick={() => setTracing(!tracing)}
        >
          Trace bracket
        </SignatureButton>
      </figcaption>
    </figure>
  );
}
