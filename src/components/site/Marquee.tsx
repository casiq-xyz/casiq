/* A band of large words that loops sideways (CSS only). The text is written twice so the loop has no seam. */
export function Marquee({ words, reverse = false, bright = false }: { words: string[]; reverse?: boolean; bright?: boolean }) {
  const run = (key: string) => (
    <span key={key} aria-hidden={key === "b" ? "true" : undefined}>
      {words.map((w, i) => (
        <span key={i} style={{ padding: 0 }}>
          {w}
          <i>/</i>{" "}
        </span>
      ))}
    </span>
  );
  return (
    <div className={`marquee ${reverse ? "rev" : ""} ${bright ? "bright" : ""}`}>
      <div className="track">
        {run("a")}
        {run("b")}
      </div>
    </div>
  );
}
