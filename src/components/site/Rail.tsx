"use client";

import { useEffect, useState } from "react";

/* The reference's numbered section rail on the right edge (home only, wide screens): the section in view is lit. */
export function Rail({ items }: { items: { id: string; label: string }[] }) {
  const [on, setOn] = useState(items[0]?.id);
  useEffect(() => {
    const io = new IntersectionObserver(
      (en) => {
        for (const e of en) if (e.isIntersecting) setOn(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    items.forEach((i) => {
      const el = document.getElementById(i.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [items]);
  return (
    <nav className="rail" aria-label="Sections">
      {items.map((it, n) => (
        <a key={it.id} href={`#${it.id}`} className={on === it.id ? "on" : ""}>
          <span className="bar" />
          <span>
            <span className="n">{String(n + 1).padStart(2, "0")}</span>
            <span className="lbl">{it.label}</span>
          </span>
        </a>
      ))}
    </nav>
  );
}

/* Round "back to top" button that appears after the first screen. */
export function ToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const f = () => setShow(window.scrollY > window.innerHeight * 0.8);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <button type="button" className="totop" data-show={show} aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M8 13V3M3.5 7.5L8 3l4.5 4.5" />
      </svg>
    </button>
  );
}
