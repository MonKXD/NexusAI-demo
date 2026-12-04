// Sensors connect in Phase 5. Until then every value is "--" and fire is never shown as safe.
export function LiveStatusCard() {
  return (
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
  );
}
