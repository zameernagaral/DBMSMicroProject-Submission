import {
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { Tabs, type Tab } from "../headless/Tabs";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: "primary" | "secondary";
};

export function SignatureButton({
  variant = "primary",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      data-vql={variant === "primary" ? "primary-button" : undefined}
      className={`signature-button is-${variant} ${className ?? ""}`}
    />
  );
}

export function SignatureCard({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="signature-card" aria-labelledby={id}>
      <h2 id={id}>{heading}</h2>
      {children}
    </section>
  );
}

type InputProps = ComponentPropsWithoutRef<"input"> & {
  label: string;
  hint?: string;
  error?: string;
};

export function SignatureInput({
  label,
  hint,
  error,
  id,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const description = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined;
  const describedBy = [props["aria-describedby"], description]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="signature-field">
      <label htmlFor={inputId}>{label}</label>
      <input
        {...props}
        id={inputId}
        className={`field ${props.className ?? ""}`}
        aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={describedBy || undefined}
      />
      {error ? (
        <p id={description} role="alert">
          {error}
        </p>
      ) : (
        hint && <p id={description}>{hint}</p>
      )}
    </div>
  );
}

export function SignatureTabs({
  label,
  items,
}: {
  label: string;
  items: readonly Tab[];
}) {
  return <Tabs label={label} items={items} className="signature-tabs" />;
}

export function SignatureEmptyState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="signature-empty">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}

const consentKey = "arena_cookie_consent";
export type CookieConsent = "essential" | "optional";

export function CookieConsentBanner({
  onConsent,
}: {
  onConsent?: (choice: CookieConsent) => void;
}) {
  const [choice, setChoice] = useState<CookieConsent | null>(() => {
    try {
      const stored = localStorage.getItem(consentKey);
      return stored === "essential" || stored === "optional" ? stored : null;
    } catch {
      return null;
    }
  });
  const heading = useId();

  function save(next: CookieConsent) {
    try {
      localStorage.setItem(consentKey, next);
    } catch {
      /* Keep the choice for this session. */
    }
    setChoice(next);
    onConsent?.(next);
  }

  if (choice)
    return (
      <button
        className="shell-control"
        type="button"
        onClick={() => setChoice(null)}
      >
        Change cookie preferences
      </button>
    );
  return (
    <section className="cookie-banner" aria-labelledby={heading}>
      <h2 id={heading}>Cookie preferences</h2>
      <p>
        Essential storage keeps you signed in. Choose whether to allow optional
        cookies.
      </p>
      <div className="signature-actions">
        <SignatureButton variant="secondary" onClick={() => save("essential")}>
          Essential only
        </SignatureButton>
        <SignatureButton variant="secondary" onClick={() => save("optional")}>
          Allow optional
        </SignatureButton>
      </div>
    </section>
  );
}
