"use client";

import { useEffect, useRef, useState } from "react";

/*
 * The reference's pinned word story, carrying the one sum CASIQ is about: the section is pinned for three screens and the
 * scroll position picks the word on screen. Without the motion gate (no JS, reduced motion) all four words stack as text.
 */
const WORDS: { w: React.ReactNode; s: string }[] = [
  { w: <>Reward</>, s: "What the task pays the agent's manager. The number everyone looks at first." },
  { w: <>− Data</>, s: "Datasets, APIs, licences the task needs. Often priced per call, often forgotten in the quote." },
  { w: <>− Compute</>, s: "Model calls, GPU time, the machine the agent runs on. An estimate before, an invoice after." },
  { w: <>= <span className="acc">What is left</span></>, s: "The only number that says which task to take. CASIQ writes it down before the work and checks it after." },
];

export function Story() {
  const ref = useRef<HTMLElement>(null);
  const [i, setI] = useState(0);
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = () => {
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const k = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      setP(k);
      setI(Math.min(WORDS.length - 1, Math.floor(k * WORDS.length)));
    };
    f();
    window.addEventListener("scroll", f, { passive: true });
    window.addEventListener("resize", f);
    return () => {
      window.removeEventListener("scroll", f);
      window.removeEventListener("resize", f);
    };
  }, []);
  return (
    <section className="story" ref={ref} id="sum" aria-label="The sum">
      <div className="story-pin">
        <p className="story-count" aria-hidden="true">
          <b>{String(i + 1).padStart(2, "0")}</b> / {String(WORDS.length).padStart(2, "0")}
        </p>
        {WORDS.map((x, n) => (
          <p key={n} className="story-word" data-on={n === i}>
            {x.w}
            <small>{x.s}</small>
          </p>
        ))}
        <span className="story-prog" style={{ "--p": p } as React.CSSProperties} />
      </div>
    </section>
  );
}
