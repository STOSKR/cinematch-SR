export default function Loading() {
  return (
    <section className="loading-screen" aria-live="polite" aria-busy="true">
      <div className="loading-hero">
        <div className="loading-copy">
          <span className="loading-kicker skeleton-line title" />
          <div className="skeleton-line loading-title" />
          <div className="skeleton-line body" />
          <div className="skeleton-line body short" />
          <div className="loading-actions">
            <span className="skeleton-chip loading-button" />
            <span className="skeleton-chip loading-button secondary" />
          </div>
        </div>
        <div className="loading-stack">
          {Array.from({ length: 3 }).map((_, index) => (
            <div className="loading-poster poster-skeleton" key={index} />
          ))}
        </div>
      </div>

      <div className="loading-rail">
        {Array.from({ length: 3 }).map((_, index) => (
          <article className="loading-card skeleton-card" key={index}>
            <div className="skeleton-line title" />
            <div className="skeleton-line body" />
          </article>
        ))}
      </div>
    </section>
  );
}