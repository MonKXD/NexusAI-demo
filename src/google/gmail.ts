// Sends a reminder e-mail from the signed-in person's OWN Gmail. The app has no server, so the person signs in with Google
// on this device, the app gets a short-lived token that can only send mail, and nothing is stored. The Google client id is
// public (not a secret); it comes from VITE_GOOGLE_CLIENT_ID. Without it the feature shows "Not set up".

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env;
export const googleClientId = (): string => (env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
export const gmailConfigured = (): boolean => /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(googleClientId());

const EMAIL_RE = /^[^\s@<>",;]{1,64}@[^\s@<>",;]{1,200}\.[A-Za-z]{2,}$/;
export const isEmail = (v: string) => EMAIL_RE.test(v.trim());

/** Plain ASCII passes through, anything else becomes an RFC 2047 encoded word. Line breaks are refused (header injection). */
export function encodeHeader(v: string): string {
  if (/[\r\n]/.test(v)) throw new Error('A header cannot contain a line break.');
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7e]*$/.test(v)) return v;
  return `=?UTF-8?B?${toBase64(new TextEncoder().encode(v))}?=`;
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
const base64url = (bytes: Uint8Array) => toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The message in Gmail's "raw" form: an RFC 822 text mail with a UTF-8 body, base64url encoded. */
export function buildRaw(to: string, subject: string, body: string): string {
  const addr = to.trim();
  if (!isEmail(addr)) throw new Error('That is not a valid e-mail address.');
  const text = body.replace(/\r?\n/g, '\r\n');
  const mime = [`To: ${addr}`, `Subject: ${encodeHeader(subject)}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', toBase64(new TextEncoder().encode(text)).replace(/(.{76})/g, '$1\r\n')].join('\r\n');
  return base64url(new TextEncoder().encode(mime));
}

interface TokenResponse { access_token?: string; error?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string }) => void }
declare global { interface Window { google?: { accounts: { oauth2: { initTokenClient: (c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: () => void }) => TokenClient } } } } }

let loading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  loading ??= new Promise<void>((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => res();
    s.onerror = () => { loading = null; rej(new Error('Could not load Google sign-in. Check the connection.')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** Opens Google's own sign-in and consent window. The token lives only in memory and can only send mail. */
export async function requestSendToken(): Promise<string> {
  if (!gmailConfigured()) throw new Error('Gmail is not set up.');
  await loadScript();
  return new Promise<string>((res, rej) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: googleClientId(),
      scope: GMAIL_SCOPE,
      callback: (r) => (r.access_token ? res(r.access_token) : rej(new Error('Google did not allow it.'))),
      error_callback: () => rej(new Error('The Google window was closed.')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export async function sendGmail(token: string, to: string, subject: string, body: string): Promise<void> {
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: buildRaw(to, subject, body) }),
  });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Gmail refused. Sign in again.' : 'Gmail could not send it.');
}
