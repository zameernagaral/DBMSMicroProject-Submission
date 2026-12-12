import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link, NavLink, useLocation, matchPath } from "react-router-dom";
import { Disclosure } from "./headless/Disclosure";
import { paletteOverrides } from "../lib/palette";

export type ShellLink = { label: string; to: string };
export type ShellGroup = { label: string; links: readonly ShellLink[] };
export type ShellItem = ShellLink | ShellGroup;

type Props = {
  children: ReactNode;
  navItems: readonly ShellItem[];
  account?: { username: string; signOut: () => void };
  palette?: unknown;
  brand: string;
  footer?: ReactNode;
  admin?: boolean;
};

function ShellNavLink({
  item,
  close,
}: {
  item: ShellLink;
  close?: () => void;
}) {
  return (
    <NavLink to={item.to} end onClick={() => close?.()}>
      {item.label}
    </NavLink>
  );
}

export function AppShell({
  children,
  navItems,
  account,
  palette,
  brand,
  footer,
  admin,
}: Props) {
  const { pathname, key } = useLocation();
  const [scrolled, setScrolled] = useState(() => window.scrollY > 0);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      className="app-shell"
      data-admin={admin || undefined}
      style={paletteOverrides(palette) as CSSProperties}
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="shell-header" data-scrolled={scrolled}>
        <div className="shell-container shell-bar">
          <Link className="shell-brand" to="/" aria-label={brand + " home"}>
            {brand}
          </Link>
          {navItems.length > 0 && (
            <>
              <nav className="shell-desktop-nav" aria-label="Primary">
                {navItems.map((item) =>
                  "to" in item ? (
                    <ShellNavLink item={item} key={item.to} />
                  ) : (
                    <Disclosure
                      key={`${key}-${item.label}`}
                      label={item.label}
                      active={item.links.some(({ to }) =>
                        matchPath({ path: to, end: true }, pathname),
                      )}
                      className="shell-group"
                    >
                      {(close) =>
                        item.links.map((link) => (
                          <ShellNavLink
                            item={link}
                            key={link.to}
                            close={close}
                          />
                        ))
                      }
                    </Disclosure>
                  ),
                )}
              </nav>
              <nav className="shell-mobile-nav" aria-label="Primary">
                <Disclosure label="Menu" key={key}>
                  {(close) =>
                    navItems.map((item) =>
                      "to" in item ? (
                        <ShellNavLink item={item} key={item.to} close={close} />
                      ) : (
                        <div
                          key={item.label}
                          role="group"
                          aria-label={item.label}
                          className="shell-mobile-group"
                        >
                          <span aria-hidden="true">{item.label}</span>
                          {item.links.map((link) => (
                            <ShellNavLink
                              item={link}
                              key={link.to}
                              close={close}
                            />
                          ))}
                        </div>
                      ),
                    )
                  }
                </Disclosure>
              </nav>
            </>
          )}
          <Disclosure
            label="Account"
            key={`${key}-account`}
            className="shell-group shell-account"
          >
            {(close) =>
              account ? (
                <>
                  {!admin && (
                    <NavLink to="/account" onClick={() => close()}>
                      Account settings
                    </NavLink>
                  )}
                  <span className="shell-account-name">{account.username}</span>
                  <button
                    className="shell-control"
                    type="button"
                    onClick={() => {
                      close(true);
                      account.signOut();
                    }}
                  >
                    {admin ? "Logout" : "Sign out"}
                  </button>
                </>
              ) : (
                <NavLink end to="/login" onClick={() => close()}>
                  Sign in
                </NavLink>
              )
            }
          </Disclosure>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="shell-container shell-content"
      >
        {children}
      </main>
      {footer}
    </div>
  );
}
