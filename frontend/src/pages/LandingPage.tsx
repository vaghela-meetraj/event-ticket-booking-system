export function LandingPage() {
  return (
    <main className="page-frame landing-hero">
      <div className="landing-copy">
        <h1>The good stuff<br /> happens live.</h1>
        <p>Discover what’s on, <em>make a plan</em>, and keep your tickets in one place.</p>
      </div>
      <img
        className="landing-photo"
        src="/images/live-hero.jpg"
        width={1320}
        height={990}
        alt="A singer performing under spotlights in front of a live audience"
        fetchPriority="high"
      />
    </main>
  );
}
