import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import type { ShellItem, ShellLink } from "../components/AppShell";
import { BracketSheet } from "../components/signature/BracketSheet";
import {
  CookieConsentBanner,
  SignatureButton,
  SignatureInput,
} from "../components/signature/components";
import { useAuth } from "../context/AuthContext";
import { API_URL, get, post } from "../lib/api";

type PublishedSection = {
  id: number;
  title: string;
  body: string;
  ctaLabel: string | null;
  ctaPath: string | null;
  imageId: number | null;
  alt: string | null;
};
type Page = {
  slug: string;
  title: string;
  description: string;
  sections: PublishedSection[];
};

type Section = { title: string; body: string };
export type Site = {
  headings: Record<string, [string, string]>;
  wordmark: string;
  businessName: string;
  businessAddress: string | null;
  supportEmail: string;
  description: string;
  theme: Record<string, string>;
  publicNav: ShellItem[];
  userNav: ShellItem[];
  adminLinks: ShellLink[];
  hero: Section & {
    eyebrow: string;
    action: string;
    caption: string;
    toggle: string;
  };
  pricing: Section;
  faqTitle: string;
  faqs: Section[];
  footerLinks: ShellLink[];
  legal: Record<string, Section>;
  pages: Page[];
  maintenance?: boolean;
};

export function useSite() {
  const { pathname } = useLocation();
  const [site, setSite] = useState<Site>();
  const [error, setError] = useState("");
  useEffect(() => {
    let mounted = true;
    get("/v1/site")
      .then((data) => {
        if (mounted) setSite(data);
      })
      .catch((err) => {
        if (mounted) setError(err.message);
      });
    return () => {
      mounted = false;
    };
  }, [pathname]);
  return { site, error };
}

function usePageMetadata(page: Page | undefined) {
  useEffect(() => {
    if (!page) return;
    const title = document.title;
    const description = document.createElement("meta");
    description.name = "description";
    description.content = page.description;
    document.title = page.title;
    document.head.append(description);
    return () => {
      document.title = title;
      description.remove();
    };
  }, [page]);
}

export function Program({
  site,
  destination,
}: {
  site: Site;
  destination: string;
}) {
  usePageMetadata(site.pages.find((page) => page.slug === "home"));
  return (
    <>
      <section className="kit-hero program-hero">
        <div>
          <small>{site.hero.eyebrow}</small>
          <h1>{site.hero.title}</h1>
          <p>{site.hero.body}</p>
          <Link
            className="signature-button is-primary"
            data-vql="primary-button"
            to={destination}
          >
            {site.hero.action}
          </Link>
        </div>
        <BracketSheet caption={site.hero.caption} toggle={site.hero.toggle} />
      </section>
      <section className="program-section">
        <h2>{site.pricing.title}</h2>
        <p>{site.pricing.body}</p>
      </section>
      <section className="program-section">
        <h2>{site.faqTitle}</h2>
        <div>
          {site.faqs.map((item) => (
            <details key={item.title}>
              <summary>{item.title}</summary>
              <p>{item.body}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}

export function CmsSections({ sections }: { sections: PublishedSection[] }) {
  return sections.map((section) => (
    <section className="program-section" key={section.id}>
      <h2>{section.title}</h2>
      <div>
        <p>{section.body}</p>
        {section.imageId && (
          <img
            src={API_URL + "/v1/site/media/" + section.imageId}
            alt={section.alt ?? ""}
          />
        )}
        {section.ctaLabel && section.ctaPath && (
          <Link className="signature-button is-secondary" to={section.ctaPath}>
            {section.ctaLabel}
          </Link>
        )}
      </div>
    </section>
  ));
}

export function PublishedPage({ pages }: { pages: Page[] }) {
  const { slug } = useParams();
  const page = pages.find((item) => item.slug === slug && slug !== "home");
  usePageMetadata(page);
  if (!page)
    return (
      <section className="reading">
        <h1>Page not found</h1>
        <Link to="/">Home</Link>
      </section>
    );
  return (
    <>
      <header className="page-heading">
        <h1>{page.title}</h1>
      </header>
      <CmsSections sections={page.sections} />
    </>
  );
}

export function Footer({ site }: { site: Site }) {
  return (
    <footer className="shell-container program-footer">
      <div>
        <strong>{site.businessName}</strong>
        <p>{site.description}</p>
        {site.businessAddress && <address>{site.businessAddress}</address>}
        {site.supportEmail && (
          <a href={"mailto:" + site.supportEmail}>{site.supportEmail}</a>
        )}
      </div>
      <nav aria-label="Legal">
        {site.footerLinks.map((link) => (
          <Link key={link.to} to={link.to}>
            {link.label}
          </Link>
        ))}
      </nav>
      <CookieConsentBanner />
    </footer>
  );
}

export function Legal({ document }: { document: Section }) {
  return (
    <article className="reading">
      <h1>{document.title}</h1>
      <p>{document.body}</p>
    </article>
  );
}

export function Signup() {
  const { login } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim().toLowerCase();
    const password = String(fields.get("password"));
    setBusy(true);
    setError("");
    try {
      await post("/v1/auth/signup", {
        email,
        password,
        consent: fields.has("consent"),
      });
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="reading auth-form">
      <h1>Create account</h1>
      <form onSubmit={submit}>
        <SignatureInput
          label="Email"
          name="email"
          autoComplete="email"
          type="email"
          required
          maxLength={191}
        />
        <SignatureInput
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          hint="Use at least 12 characters."
        />
        <label>
          <input type="checkbox" name="consent" required /> I accept the{" "}
          <Link to="/terms" target="_blank">
            terms
          </Link>{" "}
          and have read the{" "}
          <Link to="/privacy" target="_blank">
            privacy policy
          </Link>
          .
        </label>
        {error && <p role="alert">{error}</p>}
        <SignatureButton disabled={busy} type="submit">
          Create account
        </SignatureButton>
      </form>
      <Link to="/login">Already registered? Sign in</Link>
    </section>
  );
}

export function Account() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function request() {
    setBusy(true);
    try {
      await post("/v1/account/delete-request", {});
      setMessage("Your deletion request has been recorded.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="reading">
      <h1>Account settings</h1>
      <p>
        Request a review for deletion of your account and its personal data.
      </p>
      <SignatureButton onClick={request} disabled={busy}>
        Request data deletion
      </SignatureButton>
      <p role="status">{message}</p>
    </section>
  );
}
