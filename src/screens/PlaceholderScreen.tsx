import type { Tab } from '../roles';

// Every real screen is built in a later phase. Nothing here shows readings.
export function PlaceholderScreen({ tab, roleLabel }: { tab: Tab; roleLabel: string }) {
  const isHome = tab.path === 'home';
  return (
    <>
      <h1>{isHome ? `Namaste, ${roleLabel}` : tab.label}</h1>
      <p className="muted">Skeleton screen. The real {tab.label.toLowerCase()} screen is built in Phase {tab.phase}.</p>
      {isHome && (
        <section className="card" aria-labelledby="live-h">
          <div className="row">
            <h2 id="live-h">Live status</h2>
            <span className="chip warn">No live data yet</span>
          </div>
          <div className="stats">
            {['Fire', 'Power', 'Water tank'].map((n) => (
              <div key={n}>
                <span className="muted small">{n}</span>
                <strong className="dash" aria-label={`${n}: no reading`}>
                  --
                </strong>
              </div>
            ))}
          </div>
          <p className="muted small">
            Sensors connect in Phase 5. Until a current reading exists, fire status is never shown as safe.
          </p>
        </section>
      )}
    </>
  );
}
