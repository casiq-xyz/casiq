"use client";

import { useEffect, useRef, useState } from "react";

/*
 * The reference's scrambled band, given a meaning: glyphs churn, then settle letter by letter into the sentence when the band
 * scrolls into view, and churn again when it leaves. Without JavaScript (or with reduced motion) the sentence is plain text.
 */
const GLYPHS = "%$#@?<>=+*/&§!";

export function Scramble({ text }: { text: string }) {
  const [shown, setShown] = useState<{ ch: string; ok: boolean }[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let t0 = 0;
    let settle = false;
    const tick = (now: number) => {
      if (!t0) t0 = now;
      const k = settle ? Math.min(1, (now - t0) / 1400) : 0;
      const fixed = Math.floor(k * text.length);
      setShown([...text].map((c, i) => (c === " " ? { ch: " ", ok: true } : i < fixed ? { ch: c, ok: true } : { ch: GLYPHS[(Math.random() * GLYPHS.length) | 0], ok: false })));
      if (!settle || k < 1) raf = window.setTimeout(() => requestAnimationFrame(tick), 70) as unknown as number;
    };
    const io = new IntersectionObserver((en) => {
      const vis = en[0]?.isIntersecting ?? false;
      clearTimeout(raf);
      settle = vis;
      t0 = 0;
      requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(raf);
    };
  }, [text]);
  return (
    <div className="scramble" ref={ref}>
      <p aria-label={text}>
        {shown ? (
          shown.map((s, i) => (
            <span key={i} className={s.ok ? "ok" : ""} aria-hidden="true">
              {s.ch === " " ? " " : s.ch}
            </span>
          ))
        ) : (
          <span className="ok">{text}</span>
        )}
      </p>
    </div>
  );
}
