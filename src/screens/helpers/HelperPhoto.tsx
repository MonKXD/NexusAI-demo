import { useEffect, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { findHelperPhoto, removeHelperPhoto, saveHelperPhoto, watchHelperPhotos } from '../../helpers/service';
import { photoToHelper } from '../../helpers/photo';
import type { Helper } from '../../helpers/types';

/** The resident's own helper photos by pass code. `null` while loading. */
export function useHelperPhotos(me: Profile): Record<string, string> | null {
  const [m, setM] = useState<Record<string, string> | null>(null);
  useEffect(() => watchHelperPhotos(me, setM, () => setM({})), [me.uid, me.societyId]);
  return m;
}

/** On a helper's card: the photo (or initials), and add, change or remove it. Pick from the gallery or take one with the camera. */
export function PhotoEditor({ me, helper, photo }: { me: Profile; helper: Helper; photo: string | undefined }) {
  const t = useT();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr(''); setBusy(true);
    try { await saveHelperPhoto(me, helper, await photoToHelper(f)); } catch (e) { setErr(t((e as Error).message || 'Could not save the photo. Try again.')); } finally { setBusy(false); }
  };
  const remove = async () => { setErr(''); setBusy(true); try { await removeHelperPhoto(me, helper); } catch { setErr(t('Could not remove the photo. Try again.')); } finally { setBusy(false); } };
  return (
    <div className="helper-photo">
      {photo ? <img src={photo} width={64} height={64} alt={t('Photo of {name}', { name: helper.name })} className="helper-face" /> : <span className="helper-face helper-initial" aria-hidden="true">{helper.name.trim().charAt(0).toUpperCase()}</span>}
      <div className="helper-photo-side">
        <div className="helper-photo-actions">
        <label className="btn ghost">
          {photo ? t('Change photo') : t('Add photo')}
          <input type="file" accept="image/*" hidden disabled={busy} aria-label={`${photo ? t('Change photo') : t('Add photo')} ${helper.name}`} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {photo && <button type="button" className="btn ghost" disabled={busy} aria-label={`${t('Remove photo')} ${helper.name}`} onClick={() => void remove()}>{t('Remove photo')}</button>}
        </div>
        <p className="muted small">{t('Only the guard sees it, after typing this pass code at the gate.')}</p>
        {err && <p role="alert" className="error">{err}</p>}
      </div>
    </div>
  );
}

/** For the guard, after a valid code: the face to compare, or a clear "no photo". */
export function GuardPhoto({ societyId, code, name }: { societyId: string; code: string; name: string }) {
  const t = useT();
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  useEffect(() => { let off = false; setPhoto(undefined); void findHelperPhoto(societyId, code).then((p) => { if (!off) setPhoto(p); }); return () => { off = true; }; }, [societyId, code]);
  if (photo === undefined) return <p className="muted small">{t('Loading photo…')}</p>;
  return photo
    ? <img src={photo} width={120} height={120} alt={t('Photo of {name}', { name })} className="helper-face helper-face-big" />
    : <p className="muted small">{t('No photo on file. Check the name and face with the resident if unsure.')}</p>;
}
