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

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`,
  );
  const created = !tag;
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    document.head.append(tag);
  }
  const previous = tag.content;
  tag.content = content;
  return () => {
    if (created) tag?.remove();
    else if (tag) tag.content = previous;
  };
}

function usePageMetadata(
  meta:
    | {
        title: string;
        description: string;
        siteName?: string;
        schemaType?: "WebSite" | "WebPage";
      }
    | undefined,
) {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!meta) return;
    const prevTitle = document.title;
    const cleanTitle = meta.title.trim() || "Arena Control";
    const cleanDesc =
      meta.description.trim() ||
      "Follow team rosters, match results and tournament standings in the Arena Control database.";
    const canonicalHref = window.location.origin + pathname;

    document.title = cleanTitle;
    const restoreDesc = upsertMeta("name", "description", cleanDesc);
    const restoreOgTitle = upsertMeta("property", "og:title", cleanTitle);
    const restoreOgDesc = upsertMeta("property", "og:description", cleanDesc);
    const restoreOgUrl = upsertMeta("property", "og:url", canonicalHref);

    let canonical = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    const createdCanonical = !canonical;
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    const prevCanonical = canonical.href;
    canonical.href = canonicalHref;

    const ldJson = document.createElement("script");
    ldJson.type = "application/ld+json";
    ldJson.dataset.arenaSeo = "true";
    ldJson.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": meta.schemaType ?? "WebPage",
      name: cleanTitle,
      description: cleanDesc,
      url: canonicalHref,
      ...(meta.siteName
        ? { publisher: { "@type": "Organization", name: meta.siteName } }
        : {}),
    });
    document.head.append(ldJson);

    return () => {
      document.title = prevTitle;
      restoreDesc();
      restoreOgTitle();
      restoreOgDesc();
      restoreOgUrl();
      ldJson.remove();
      if (createdCanonical) canonical?.remove();
      else if (canonical) canonical.href = prevCanonical;
    };
  }, [meta, pathname]);
}

export function Program({
  site,
  destination,
}: {
  site: Site;
  destination: string;
}) {
  const homePage = site.pages.find((page) => page.slug === "home");
  usePageMetadata({
    title: homePage?.title || `${site.businessName} · Esports Management`,
    description: homePage?.description || site.hero.body || site.description,
    siteName: site.businessName,
    schemaType: "WebSite",
  });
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
            loading="lazy"
            decoding="async"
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
  usePageMetadata({
    title: `${document.title} · Arena Control`,
    description: document.body.slice(0, 160),
  });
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
