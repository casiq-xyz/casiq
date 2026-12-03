/*
 * A display word split into letters that rise one after another when it enters the view (Motion.tsx adds .in). Each word is
 * kept whole and words wrap at real spaces, so long titles still fit a 360 px screen.
 */
export function Letters({ text, className = "" }: { text: string; className?: string }) {
  let n = 0;
  const words = text.split(" ");
  return (
    <span className={`letters ${className}`} data-letters="" aria-label={text}>
      {words.map((w, wi) => (
        <span key={wi}>
          <span className="wd" aria-hidden="true">
            {[...w].map((ch, i) => (
              <span key={i} className="l" style={{ "--i": n++ } as React.CSSProperties}>
                {ch}
              </span>
            ))}
          </span>
          {wi < words.length - 1 ? " " : null}
        </span>
      ))}
    </span>
  );
}
