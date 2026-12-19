import { useT } from '../../i18n/I18nProvider';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Profile } from '../../auth/types';
import { saveBoard, watchBoards, type Board } from '../../utilities/service';
import { useMe } from '../complaints/shared';
import { AlertLog } from './shared';

export function DevicesScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

const ago = (t: number | null) => { if (t === null) return 'never'; const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };

function BoardCard({ me, b, run }: { me: Profile; b: Board; run: (fn: () => Promise<void>, ok: string) => void }) {
  const tr = useT();
  const [label, setLabel] = useState(b.label);
  const [place, setPlace] = useState(b.location);
  const shown = b.label || 'Unnamed board';
  const status = b.lastSeen === null ? ['muted', 'Never reported'] : b.live ? ['ok', 'Live'] : ['bad', 'Offline'];
  return (
    <li className="card" aria-label={tr('Board {shown}', { shown })}>
      <div className="row"><strong>{shown}</strong><span className="chips"><span className={`chip ${status[0]}`}>{status[1]}</span>{b.demo && <span className="chip warn">{tr('DEMO data')}</span>}{b.retired && <span className="chip muted">{tr('Hidden')}</span>}</span></div>
      <p className="small muted">{tr('Last report')} {ago(b.lastSeen)} {tr('· Board id')} <code>{b.id}</code></p>
      <p className="small">{tr('Sends:')} {b.sends.length ? b.sends.join(', ') : '--'}</p>
      <label className="field"><span>{tr('Name')}</span><input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder={tr('Tank room board')} /></label>
      <label className="field"><span>{tr('Place')}</span><input value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} placeholder={tr('Block A roof')} /></label>
      <div className="chips">
        <button type="button" className="btn" disabled={!label.trim()} onClick={() => run(() => saveBoard(me, b.id, label, place, b.retired), 'Board details saved.')}>{tr('Save details')}</button>
        <button type="button" className="btn ghost" disabled={!label.trim() && !b.named} onClick={() => run(() => saveBoard(me, b.id, label.trim() || b.label || b.id.slice(0, 8), place, !b.retired), b.retired ? 'Board shown again.' : 'Board hidden.')}>{b.retired ? tr('Show again') : tr('Hide board')}</button>
      </div>
    </li>
  );
}

function Inner({ me }: { me: Profile }) {
  const tr = useT();
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => watchBoards(me, setBoards, () => setBoards([])), [me.uid]);
  const run = (fn: () => Promise<void>, ok: string) => { setErr(''); setMsg(''); fn().then(() => setMsg(ok), () => setErr(tr('Could not save. Try again.'))); };
  const active = boards?.filter((b) => !b.retired) ?? [];
  const hidden = boards?.filter((b) => b.retired) ?? [];
  const live = active.filter((b) => b.live).length;
  return (
    <>
      <h1>{tr('Devices')}</h1>
      <p className="muted small">{tr('The ESP32 sensor boards of this society. A board appears here by itself the first time it reports. Its sign-in is created in the Firebase console, not in this app (see docs/HARDWARE.md). Hiding a board only hides it here: to stop it completely, disable its sign-in in the console.')}</p>
      <p className="small"><Link to="/hardware">{tr('Hardware prototype: sensors, pins and live values')}</Link></p>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      {boards === null && <p className="muted">{tr('Loading…')}</p>}
      {boards && <div className="counts" aria-label={tr('Device summary')}><div className="count-box"><b>{active.length}</b><span>{tr('Boards')}</span></div><div className="count-box"><b>{live}</b><span>{tr('Live')}</span></div><div className="count-box"><b>{active.length - live}</b><span>{tr('Offline or never reported')}</span></div></div>}
      {boards && active.length === 0 && <p className="muted">{tr('No board has reported yet.')}</p>}
      <ul className="plain-list bills">{active.map((b) => <BoardCard key={b.id} me={me} b={b} run={run} />)}</ul>
      {hidden.length > 0 && <><h2>{tr('Hidden boards')}</h2><ul className="plain-list bills">{hidden.map((b) => <BoardCard key={b.id} me={me} b={b} run={run} />)}</ul></>}
      <AlertLog me={me} types={['deviceAlert']} title={tr('Device alert log')} empty="No device alerts yet." />
    </>
  );
}
