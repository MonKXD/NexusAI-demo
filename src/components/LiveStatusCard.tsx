import { useT } from '../i18n/I18nProvider';
import { Link } from 'react-router-dom';
import { useSensors } from '../sensors/SensorProvider';
import { chooseCurrent, fireView, metricText, type Current } from '../sensors/types';

const NONE: Current = chooseCurrent(null, null, 0);

export function SourceChip({ s }: { s: Current | null }) {
  const tr = useT();
  const c = s ?? NONE;
  if (c.state === 'offline') return <span className="chip bad">{tr('Sensor offline')}</span>;
  if (c.state === 'none') return <span className="chip warn">{tr('No live data yet')}</span>;
  return (
    <span className="chips">
      <span className="chip ok">{tr('Live ·')} {c.source === 'local' ? tr('Wi-Fi') : tr('Cloud')}</span>
      {c.reading?.demo && <span className="chip warn">{tr('DEMO data')}</span>}
    </span>
  );
}

/** Home summary. Every value is "--" until a current reading exists; fire is never shown as safe without one. */
export function LiveStatusCard({ link }: { link?: string }) {
  const tr = useT();
  const s = useSensors();
  const c = s ?? NONE;
  const fire = fireView(c);
  const power = metricText(c, (r) => r.power, 0, 'W', 'Power');
  const tank = metricText(c, (r) => r.tankLevel, 0, '%', 'Water tank');
  const items: { name: string; text: string; aria: string; tone?: string }[] = [
    { name: 'Fire', text: fire.label, aria: fire.aria, tone: fire.tone },
    { name: 'Power', ...power },
    { name: 'Water tank', ...tank },
  ];
  return (
    <section className="card" aria-labelledby="live-h">
      <div className="row">
        <h2 id="live-h">{tr('Live status')}</h2>
        <SourceChip s={c} />
      </div>
      <div className="stats">
        {items.map((i) => (
          <div key={i.name}>
            <span className="muted small">{i.name}</span>
            <strong className={`dash ${i.tone ? `tone-${i.tone}` : ''} ${i.text.length > 6 ? 'small-val' : ''}`} aria-label={i.aria}>{i.text}</strong>
          </div>
        ))}
      </div>
      {c.state === 'none' && (
        <p className="muted small">{tr('No sensor has reported yet. Until a current reading exists, fire status is never shown as safe.')}</p>
      )}
      {link && <Link to={link}>{tr('See all sensors')}</Link>}
    </section>
  );
}
