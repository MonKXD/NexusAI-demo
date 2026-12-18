import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRole } from '../RoleProvider';
import { parseCommand, type VoiceRole } from './commands';

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

const CONSENT_KEY = 'nexus.voice.consent';

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function hasConsent(): boolean {
  try { return localStorage.getItem(CONSENT_KEY) === 'yes'; } catch { return false; }
}

// Off until the person presses it. Listens once, opens a screen, stops.
// The browser (not Nexus) turns speech into text, and some browsers send the
// audio to their own speech service to do it, hence the first-use note.
export function VoiceButton() {
  const { role } = useRole();
  const navigate = useNavigate();
  const [listening, setListening] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const rec = useRef<Recognition | null>(null);

  useEffect(() => () => rec.current?.abort(), []);

  function begin() {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setNote('Voice commands are not supported in this browser. Try Chrome or Edge, or just tap.');
      return;
    }
    const r = new Ctor();
    r.lang = 'en-IN';
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const heard = e.results[0]?.[0]?.transcript ?? '';
      const res = parseCommand(heard, role.id as VoiceRole);
      if (res.kind === 'go') {
        setNote(`Opening ${res.label}`);
        navigate(res.path);
      } else if (res.kind === 'denied') {
        setNote(`${res.label} is not available for your role.`);
      } else if (res.kind === 'refused') {
        setNote(res.text);
      } else {
        setNote(`Heard “${heard}”. I only open screens, for example “open water” or “go home”.`);
      }
    };
    r.onerror = (e) => {
      setNote(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone is blocked. Allow it in the browser settings.' : e.error === 'no-speech' ? 'I did not hear anything.' : 'Voice did not work. Please tap instead.');
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setNote('Listening…');
    setListening(true);
    try { r.start(); } catch { setListening(false); }
  }

  function press() {
    if (listening) { rec.current?.stop(); return; }
    if (!hasConsent()) { setAsking(true); return; }
    begin();
  }

  function allow() {
    try { localStorage.setItem(CONSENT_KEY, 'yes'); } catch { /* private mode: just ask again next time */ }
    setAsking(false);
    begin();
  }

  return (
    <div className="voice">
      <button type="button" className="voice-btn" onClick={press} aria-pressed={listening}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
        </svg>
        <span>{listening ? 'Listening… tap to stop' : 'Voice'}</span>
      </button>
      {asking && (
        <div className="voice-ask card" role="dialog" aria-label="Voice commands privacy note">
          <p><strong>Before you use voice</strong></p>
          <p className="muted small">
            The mic is off until you press the button, and it listens once. Your browser turns the speech into text. Some browsers (Chrome, Edge) send the audio to their speech service to do this, so it is not private to this device. Nexus does not record or keep your voice. Voice only opens screens. It cannot pay, open gates or change anything.
          </p>
          <div className="row">
            <button type="button" className="btn" onClick={allow}>Allow and start</button>
            <button type="button" className="btn ghost" onClick={() => setAsking(false)}>Not now</button>
          </div>
        </div>
      )}
      {note && <p className="muted small" role="status">{note}</p>}
    </div>
  );
}
