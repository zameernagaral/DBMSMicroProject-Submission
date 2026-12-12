import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

export type Tab = { label: string; content: ReactNode };

export function Tabs({
  label,
  items,
  className,
}: {
  label: string;
  items: readonly Tab[];
  className?: string;
}) {
  const id = useId();
  const [selected, setSelected] = useState(0);
  const [focused, setFocused] = useState(0);

  function move(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    const destinations: Record<string, number> = {
      ArrowRight: (current + 1) % items.length,
      ArrowLeft: (current - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    const next = destinations[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.currentTarget.ownerDocument
      .getElementById(`${id}-tab-${next}`)
      ?.focus();
  }

  return (
    <div className={className}>
      <div role="tablist" aria-label={label}>
        {items.map(({ label: itemLabel }, index) => (
          <button
            key={itemLabel}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-controls={`${id}-panel-${index}`}
            aria-selected={selected === index}
            tabIndex={focused === index ? 0 : -1}
            onFocus={() => setFocused(index)}
            onClick={() => setSelected(index)}
            onKeyDown={(event) => move(event, index)}
          >
            {itemLabel}
          </button>
        ))}
      </div>
      {items.map(({ label: itemLabel, content }, index) => (
        <div
          key={itemLabel}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          tabIndex={0}
          hidden={selected !== index}
        >
          {content}
        </div>
      ))}
    </div>
  );
}
