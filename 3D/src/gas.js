// Copy of shared/google/gas.js in the Project dashboard repo (27 Dec 2026). Change it there first, then copy.
// ============================================================================
// gas.js — the pages' one way to the Google Apps Script that holds the
// Strategic Tanks sheet (docs/GOOGLE-MOVE.md, google-script/).
//
// Used by both the dashboard and the entry app when they are built for GitHub
// Pages (VITE_BACKEND=google). Plain JS, no React: each app draws its own
// sign-in gate around `signedIn()` / `onAuthChange()` / `renderSignInButton()`.
//
// WHO IS CALLING. The person signs in with Google Identity Services; Google
// hands the page an ID token (a signed JWT, good for one hour). Every call
// carries it and the Script checks it with Google. The token is kept in
// localStorage so the dashboard and the entry app — same origin on Pages —
// share one sign-in, and a reload does not ask again. A token that has expired,
// or that the Script refuses (401), is dropped and the gate shows again; with
// auto-select on, Google usually signs the person straight back in.
//
// THE CALL. One POST per action, body { action, idToken, ...args }, sent as
// text/plain so the browser makes no CORS preflight (Apps Script cannot answer
// one). The Script answers { ok:true, data } or { ok:false, status, error }.
// ============================================================================

// The deployed web app — always updated in place (clasp deploy -i <id>), so this
// address never changes.
export const SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyAQ_03k0tHK1-O9_Onxf2jEegmsLtrb6OunwNa1fZIGFs_sjJ7T6sonFyso95j_vWv/exec';

// The OAuth Web client (Cloud project "EPROM Strategic Tanks"). Public by design.
export const CLIENT_ID = '346856045589-hknka37ibqg74a2kmfdeqhfahi7cm3ap.apps.googleusercontent.com';

const STORE_KEY = 'eprom.st.idToken';
// A token this close to its end is treated as gone: a save that starts with
// 30 s left should not be refused halfway through the Script's own checks.
const SLACK_MS = 60 * 1000;

// ── The token ───────────────────────────────────────────────────────────────

function decode(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(part).split('').map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function read() {
  try { return localStorage.getItem(STORE_KEY); } catch { return null; }
}

function write(token) {
  try {
    if (token) localStorage.setItem(STORE_KEY, token);
    else localStorage.removeItem(STORE_KEY);
  } catch { /* private window: the token lives only in memory below */ }
}

let memoryToken = null;
const listeners = new Set();

function currentToken() {
  const token = memoryToken || read();
  if (!token) return null;
  const claims = decode(token);
  if (!claims || !claims.exp || claims.exp * 1000 - SLACK_MS < Date.now()) return null;
  return token;
}

function setToken(token) {
  memoryToken = token;
  write(token);
  listeners.forEach((fn) => fn(!!token));
}

/** Is somebody signed in right now (a token that has not run out)? */
export function signedIn() {
  return !!currentToken();
}

/** Who the token says it is: { email, name, picture, until } or null. `until` = when it runs out (ms). */
export function whoAmI() {
  const token = currentToken();
  const c = token && decode(token);
  return c ? { email: c.email, name: c.name || c.email, picture: c.picture || null, until: c.exp * 1000 } : null;
}

/** Called with true / false whenever somebody signs in or out (or the Script says the sign-in has ended). */
export function onAuthChange(fn) {
  watch();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Started by the first gate that listens, so a build that never signs in with
// Google (the old droplet build imports this file too) runs none of it.
let watching = false;
function watch() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  // The token runs out after an hour even if nothing is called; tell the gate.
  setInterval(() => {
    if ((memoryToken || read()) && !currentToken()) setToken(null);
  }, 30 * 1000);
  // Another tab (the dashboard beside the entry app) signed in or out.
  window.addEventListener('storage', (e) => {
    if (e.key === STORE_KEY) {
      memoryToken = e.newValue;
      listeners.forEach((fn) => fn(!!currentToken()));
    }
  });
}

// ── Google Identity Services ────────────────────────────────────────────────

let gisReady = null;

function loadGis() {
  if (gisReady) return gisReady;
  gisReady = new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) { resolve(window.google); return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve(window.google);
    s.onerror = () => { gisReady = null; reject(new Error('Google sign-in could not be reached. Check the connection and reload.')); };
    document.head.appendChild(s);
  }).then((google) => {
    google.accounts.id.initialize({
      client_id: CLIENT_ID,
      callback: (resp) => { if (resp?.credential) setToken(resp.credential); },
      auto_select: true,               // a person who signed in before goes straight in
      cancel_on_tap_outside: false,
      use_fedcm_for_prompt: true,
      itp_support: true,
    });
    return google;
  });
  return gisReady;
}

/**
 * Draw Google's own "Sign in with Google" button into `el`, and offer One Tap
 * (which signs a returning person in without a click). Resolves once drawn;
 * rejects with a plain sentence if Google cannot be reached.
 */
export async function renderSignInButton(el) {
  const google = await loadGis();
  if (el) {
    google.accounts.id.renderButton(el, {
      type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'en',
    });
  }
  google.accounts.id.prompt();
}

/** Forget the sign-in here, and stop Google signing this person straight back in. */
export function signOut() {
  setToken(null);
  try { window.google?.accounts?.id?.disableAutoSelect(); } catch { /* not loaded */ }
}

// ── The call ────────────────────────────────────────────────────────────────

async function post(body) {
  let res;
  try {
    res = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow',
    });
  } catch {
    const err = new Error('No connection to the sheet. Check the signal and try again.');
    err.status = 0;
    throw err;
  }
  let answer;
  try {
    answer = await res.json();
  } catch {
    const err = new Error(`The sheet answered with something unexpected (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  if (!answer.ok) {
    const err = new Error(answer.error || 'The sheet refused this.');
    err.status = answer.status || 500;
    if (err.status === 401) setToken(null);   // the gate asks again
    throw err;
  }
  return answer.data;
}

/** Call one Script action as the signed-in person. Resolves to its `data`. */
export function gas(action, args = {}) {
  const idToken = currentToken();
  if (!idToken) {
    setToken(null);
    const err = new Error('Please sign in again.');
    err.status = 401;
    return Promise.reject(err);
  }
  return post({ ...args, action, idToken });
}

/** The one action that needs nobody signed in: the sheet's fingerprint. */
export function gasVersion() {
  return post({ action: 'version' });
}
