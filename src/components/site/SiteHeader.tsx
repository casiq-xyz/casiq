"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BRAND } from "@/config/brand";
import { NAV } from "@/config/nav";
import { CaBox } from "@/components/site/CaCopy";
import { MarkGlyph } from "@/components/site/Mark";
import { CloseIcon, MenuIcon } from "@/components/site/Icons";
import { NavWallet } from "@/components/wallet/WalletButton";

/* Logo left, plain text links right (the reference's header), then the CA pill and the one wallet button. Turns solid on scroll. */
export function SiteHeader() {
  const path = usePathname();
  const [solid, setSolid] = useState(false);
  // The menu belongs to the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (f: (v: boolean) => boolean) => setOpenOn(f(open) ? path : null);
  useEffect(() => {
    const f = () => setSolid(window.scrollY > 24);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <>
      <header className={`hdr ${solid || open ? "solid" : ""}`}>
        <div className="wrap hdr-row">
          <Link href="/" className="hdr-logo" aria-label={`${BRAND.name} home`}>
            <MarkGlyph size={26} />
            <span>{BRAND.name.toUpperCase()}</span>
          </Link>
          <nav className="hdr-nav" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(n.href + "/") ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hdr-right">
            <CaBox compact testid="hdr-ca" className="hdr-ca" />
            <NavWallet />
            <button type="button" className="hdr-burger" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <nav className="drawer" aria-label="Menu">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}>
              {n.label}
            </Link>
          ))}
          <div className="mt-4">
            <CaBox testid="drawer-ca" />
          </div>
        </nav>
      ) : null}
    </>
  );
}
