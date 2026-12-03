import Link from "next/link";

export default function NotFound() {
  return (
    <section className="hero">
      <div className="wrap">
        <p className="kicker">404 · nothing here</p>
        <h1 className="display h-hero mt-6">No quote at this address.</h1>
        <Link href="/compare" className="btn solid mt-10">
          Compare two tasks
        </Link>
      </div>
    </section>
  );
}
