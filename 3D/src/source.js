// Where files and figures come from: the LIVE version. Login with Google, figures from the Google Sheet's script,
// scene from the locked files in scene/. `pack.mjs` copies this over src/source.js. Same exports as the sample version.
//   Keys: the script gives { map, <site>… } for the sites this person covers. They stay in memory, never in storage.
import { gas, gasVersion, onAuthChange, renderSignInButton, signedIn, signOut, whoAmI } from './gas.js'
const $ = s => document.querySelector(s), POLL = 30e3, shelf = new Map(), jobs = {}, text = b => new TextDecoder().decode(b), bytes = s => new TextEncoder().encode(s)
let keys, first, me = null, until = 0, arrived = null, renewed = 0

// ── Login ──
const gate = document.createElement('div'); gate.id = 'gate'; gate.hidden = true; gate.setAttribute('role', 'dialog'); gate.setAttribute('aria-modal', 'true'); gate.setAttribute('aria-labelledby', 'gatename')
gate.innerHTML = `<div class="gatecard"><header><img src="img/eprom-logo.png" alt="EPROM"><h1 id="gatename">Strategic <span>crude tanks</span></h1></header><div class="in"><p id="gatetext" role="status"></p><div id="gatebutton"></div><button id="gateother" class="main" hidden>Use another account</button><p class="small">Use the Google account your administrator put on the sheet's list of people. The same sign-in opens the dashboard and the entry app.</p></div></div>`
document.body.append(gate)
const under = () => [...document.body.children].filter(e => e != gate && e.tagName != 'SCRIPT')
function show(say, button = true) {
  $('#gatetext').textContent = say; $('#gateother').hidden = button; $('#gatebutton').hidden = !button; $('#gatebutton').replaceChildren(); gate.hidden = false; for (const e of under()) e.inert = true
  if (button) renderSignInButton($('#gatebutton')).catch(e => { $('#gatetext').textContent = e.message })
}
function hide() { if (gate.hidden) return; gate.hidden = true; for (const e of under()) e.inert = e.id == 'panel' && !e.classList.contains('on') }
const ask = say => new Promise(ok => { arrived = ok; show(say) })
const refused = say => new Promise(ok => { show(say, false); $('#gateother').onclick = () => { signOut(); ok() } })
onAuthChange(on => {
  const w = on && whoAmI(); if (w) until = w.until
  if (!me) { if (w && arrived) { arrived(); arrived = null } return }
  if (w) { if (w.email != me) return location.reload(); hide(); check() }               // the same person again: carry on where they were
  else if (Date.now() < until - 90e3) location.reload()                                  // signed out, not run out: nothing may stay in this page
  else show('Your sign-in has ended. Sign in to carry on.')
})
/** Comes back when somebody who may see the map has signed in and the map's own files are open. progress(0..1) */
export async function enter(progress) {
  let say = 'Sign in to see the 3D map.'
  for (;;) {
    if (!signedIn()) await ask(say); $('#gatetext').textContent = 'Checking who you are'; $('#gatebutton').replaceChildren()
    try { const [k, s] = await Promise.all([gas('sceneKeys'), gas('sheet')]); keys = k.keys; first = s; break }
    catch (e) { if (e.status == 401) say = 'Google did not accept that sign-in. Please try again.'; else if (e.status == 403) { await refused(e.message); say = 'Sign in to see the 3D map.' } else { hide(); throw Object.assign(new Error(e.message), { plain: e.message }) } }
  }
  const w = whoAmI(); me = w?.email || ''; until = w?.until || 0; hide(); if (!w) show('Your sign-in has ended. Sign in to carry on.')
  const who = document.createElement('p'); who.id = 'who'; const name = document.createElement('span'), out = document.createElement('button'); name.textContent = w?.name || me; name.title = me; out.textContent = 'Sign out'; out.onclick = () => { me = null; signOut(); location.reload() }; who.append(name, out); $('#rail header').append(who)
  gas('me').then(m => { if (!m.canWrite) return; const a = document.createElement('a'); a.href = '../entry/'; a.textContent = 'Entry app'; a.title = 'Record a tank reading'; out.before(a) }).catch(() => { })       // only for people who may enter readings; the map does not wait for it
  // the map's files, then the few facts of each site this person covers (where its tanks stand)
  const map = await open('map', keys.map, progress), get = p => JSON.parse(text(map.get(p))), ground = get('ground/out/ground.json'), placing = {}, tags = {}
  for (const s of await Promise.all(get('sites.json').filter(k => keys[k]).map(async k => JSON.parse(text((await open(k + '.info', keys[k])).get('info.json')))))) { Object.assign(ground.areas, s.areas); Object.assign(placing, s.placing); Object.assign(tags, s.tags) }
  for (const [p, b] of map) shelf.set(p, b); const put = (p, o) => shelf.set(p, bytes(JSON.stringify(o))); put('ground/out/ground.json', ground); put('tanks/out/placing.json', placing); put('tags.json', { tanks: tags })
}

// Ending .dat on purpose: download managers (IDM) catch .bin files and the page then gets nothing.
// ── The locked files: 12 bytes iv, then AES-GCM of gzip of [length][list of files][files]. The file's name is signed in, so no file can stand in for another ──
async function open(name, key, progress) {
  const r = await fetch(`scene/${name}.dat`, { cache: 'no-cache' }); if (!r.ok) throw new Error(`Could not load ${name} (${r.status})`)
  let all; const size = +r.headers.get('content-length')
  if (progress && size && r.body) { const parts = [], from = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await from.read(); if (done) break; parts.push(value); progress(Math.min((n += value.length) / size, 1)) } all = new Uint8Array(await new Blob(parts).arrayBuffer()) } else all = new Uint8Array(await r.arrayBuffer())
  const k = await crypto.subtle.importKey('raw', Uint8Array.from(key.match(/../g), h => parseInt(h, 16)), 'AES-GCM', false, ['decrypt'])
  const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: bytes(name) }, k, all.subarray(12)).catch(() => { throw new Error(`The key does not open ${name}`) })
  const raw = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(raw.buffer).getUint32(0)
  return new Map(JSON.parse(text(raw.subarray(4, 4 + n))).map(([p, at, len]) => [p, raw.subarray(4 + n + at, 4 + n + at + len)]))
}
export async function file(path) { const b = shelf.get(path); if (!b) throw new Error('Not in the opened files: ' + path); return new Response(b) }
export const part = key => jobs[key] ||= open(key, keys[key]).then(m => { for (const [p, b] of m) shelf.set(p, b); return [...m.keys()] }).catch(e => { delete jobs[key]; throw e })
export async function release(key) { const list = await jobs[key]; delete jobs[key]; for (const p of list || []) shelf.delete(p) }

// ── The figures ──
export const loadSheet = async () => first
export const loadHistory = tag => gas('tankHistory', { tag }), loadWatch = tag => gas('watchHistory', { tag })
let apply = null, seen = null, busy = false, good = Date.now()
/** Asks every 30 s, and when the page is looked at again, whether the sheet has changed; reads it only then. */
export function follow(f) { apply = f; check(); setInterval(check, POLL); addEventListener('focus', check); document.addEventListener('visibilitychange', check); setInterval(renew, 60e3) }
async function check() {
  if (!apply || busy || document.hidden || !signedIn()) return; busy = true
  try {
    const { version } = await gasVersion()                    // read before the sheet, so a save in between is never missed
    if (version !== seen) { const s = await gas('sheet'), names = a => a.sites.map(x => x.key).sort().join(); if (names(s) != names(first)) return location.reload(); apply(s); seen = version }
    good = Date.now(); stale(false)
  } catch (e) { if (e.status == 403) return location.reload(); if (e.status != 401) stale(true) } finally { busy = false }
}
/** Old figures must never pass for live ones. */
function stale(on) {
  let e = $('#stale'); if (!on) return e?.remove(); if (Date.now() - good < POLL * 1.5) return
  if (!e) { e = document.createElement('p'); e.id = 'stale'; e.setAttribute('role', 'status'); document.body.append(e) } e.textContent = 'No connection to the sheet. Figures as read at ' + new Date(good).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}
/** A sign-in lasts one hour. Shortly before the end Google is asked for a new one, so a meeting is not cut off. */
function renew() { const left = until - Date.now(); if (left < 6 * 60e3 && left > 60e3 && renewed != until) { renewed = until; renderSignInButton(null).catch(() => { }) } }
