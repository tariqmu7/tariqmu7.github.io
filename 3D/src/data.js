// The figures: read through source.js (sample files on this laptop, the Google Sheet's script on the web) and printed one way.
import { json } from './files.js'
export { loadSheet, loadHistory, loadWatch, follow } from './source.js'
export const loadPlaces = async () => (await json('tags.json')).tanks

// ── Printing rules, same as the dashboard's format.js: not stated = a dash, never a zero ──
export const BLANK = '—', none = v => v === null || v === undefined || v === ''
export const figure = v => { if (none(v)) return BLANK; const d = Number.isInteger(v) ? 0 : Math.min(2, String(v).split('.')[1]?.length || 0); return v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }) }
export const round = v => none(v) ? BLANK : Math.round(v).toLocaleString('en-GB')
export const metres = v => none(v) ? BLANK : v.toFixed(2) + ' m'
export const date = iso => { if (!iso) return BLANK; const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) }
// ── When a tank's figures were last saved: always Cairo time, whoever looks from wherever ──
const DAY = 864e5, CAIRO = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const stamp = iso => iso ? CAIRO.format(new Date(iso)) : BLANK
export const ago = (iso, short) => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 6e4)), [n, a, b] = m < 60 ? [m, 'min', 'minute'] : m < 1440 ? [Math.floor(m / 60), 'h', 'hour'] : [Math.floor(m / 1440), 'd', 'day']; return m < 1 ? short ? 'now' : 'just now' : short ? `${n} ${a}` : `${n} ${b}${n == 1 ? '' : 's'} ago` }
export const isFresh = t => !!t?.capturedAt && Date.now() - Date.parse(t.capturedAt) < DAY
export const freshOf = tanks => tanks.filter(isFresh).sort((a, b) => a.capturedAt < b.capturedAt ? 1 : -1)
export const STATES = [['in_service', 'green', 'In service'], ['ready', 'blue', 'Ready'], ['hold', 'amber', 'On hold'], ['out', 'grey', 'Out of service'], ['critical', 'red', 'Integrity issue']]
export const toneOf = t => (t && STATES.find(s => s[0] == t.stateCode)?.[1]) || 'grey'
/** Adds up only what the sheet states, and says how many tanks that covers. */
export function total(tanks, key = 'm3') { const h = tanks.filter(t => t.holding), s = h.filter(t => !none(t[key])); return { tanks: tanks.length, holding: h.length, stated: s.length, value: s.length ? s.reduce((n, t) => n + t[key], 0) : null } }
