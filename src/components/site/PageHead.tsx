import { Letters } from "@/components/site/Letters";

/* Inner page header in the reference's section style: a bracketed mono kicker, a tall condensed title, a lead. */
export function PageHead({ kicker, title, lead, children }: { kicker: string; title: string; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="phead glow">
      <div className="wrap">
        <p className="kicker" data-reveal="">
          [ {kicker} ]
        </p>
        <h1 className="display h-sec">
          <Letters text={title} />
        </h1>
        {lead ? (
          <div className="lead" data-reveal="" style={{ "--delay": "150ms" } as React.CSSProperties}>
            {lead}
          </div>
        ) : null}
        {children}
      </div>
    </header>
  );
}
