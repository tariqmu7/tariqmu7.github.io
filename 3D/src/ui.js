// Everything that is not 3D: the list on the left, the tank panel on the right, the name labels, the legend.
import { ago, BLANK, date, figure, freshOf, isFresh, loadHistory, loadWatch, metres, none, round, stamp, STATES, toneOf, total } from './data.js'
import { groupWatchHistory, isDone } from './watch-history.js'
const $ = s => document.querySelector(s), plural = (n, w) => `${n} ${w}${n == 1 ? '' : 's'}`
export function h(tag, props, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) if (k == 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f); else if (k == 'class') e.className = v; else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : v); e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e }
const holdText = s => s.tanks ? `${s.holding} of ${s.tanks} hold crude` : 'No tanks listed', sumNote = s => s.holding > s.stated ? `volume stated for ${s.stated} of ${s.holding}` : ''
const groups = (tanks, f) => { const m = new Map(); for (const t of tanks) { const k = f(t); m.has(k) ? m.get(k).push(t) : m.set(k, [t]) } return [...m] }

/** How long ago, kept up to date by tick(). Bright when it was in the last 24 hours. */
const age = (t, long) => t.capturedAt && h('span', { class: 'age' + (isFresh(t) ? ' new' : ''), 'data-since': t.capturedAt, 'data-long': long, title: 'Last update captured ' + stamp(t.capturedAt) }, ago(t.capturedAt, !long))

/** The tabs of the tank panel. */
const TABS = [['overview', 'Overview'], ['watch', 'Watch points'], ['readings', 'Readings']]

export class UI {
  /** act: { home, site(key), tank(tag), close, zoom(factor), north } */
  constructor(act) {
    this.act = act; this.labels = []; this.box = $('#labels'); this.token = 0
    $('#home').addEventListener('click', act.home); $('#in').addEventListener('click', () => act.zoom(.6)); $('#out').addEventListener('click', () => act.zoom(1.7)); $('#north').addEventListener('click', act.north)
    addEventListener('keydown', e => { if (e.key == 'Escape') act.close() })
    $('#legend').append(...STATES.map(([, tone, text]) => h('span', {}, h('i', { class: 'dot ' + tone }), text)), h('span', {}, h('b', { class: 'q' }, '?'), 'tank number not confirmed on site'), h('span', {}, h('b', { class: 'age new' }, '3 h'), 'updated in the last 24 h'))
  }
  progress(p, text) { if ($('#loading')?.classList.contains('failed')) return; $('#bar').style.transform = `scaleX(${p})`; if (text) $('#loadtext').textContent = text }
  ready() { document.body.classList.add('ready'); setTimeout(() => $('#loading').remove(), 900) }
  fail(text) { $('#loadtext').textContent = text; $('#loading').classList.add('failed'); $('#retry').hidden = false; $('#retry').onclick = () => location.reload() }
  busy(name) { const b = $('#busy'); b.hidden = !name; if (name) b.textContent = `Loading ${name} in detail` }
  credit(text) { $('#creditfull').textContent = text }

  /** Draws the list again from the sheet. Nothing here is written in advance: names, counts and sums all come from the data. */
  sheet(sheet, places) {
    this.data = sheet; this.places = places; this.news = this.newsKey(); $('#sample').hidden = !sheet.sample; $('#asof').textContent = sheet.newestDate ? 'Latest reading ' + date(sheet.newestDate) : 'No readings yet'
    const all = total(sheet.tanks); $('#homesum').replaceChildren(h('b', {}, round(all.value)), ' m³'); $('#homenote').textContent = [holdText(all), sumNote(all)].filter(Boolean).join(', '); this.list()
    for (const l of this.labels) l.fill?.(); if (this.tag) this.tank(this.tag, true)
  }
  newsKey() { return freshOf(this.data.tanks).map(t => t.tag).join() }
  /** Every half minute: the "how long ago" texts. true = a tank has left the last 24 hours, so its marks went too. */
  tick() {
    for (const e of document.querySelectorAll('.age[data-since]')) { const s = ago(e.dataset.since, !('long' in e.dataset)); if (e.textContent != s) e.textContent = s }
    for (const l of this.labels) if (l.tag) l.w = 0
    if (this.newsKey() == this.news) return false; this.sheet(this.data, this.places); return true
  }
  /** The tanks updated in the last 24 hours, newest first: one line that opens into the list. */
  updates() {
    const list = freshOf(this.data.tanks), all = this.data.tanks, last = all.filter(t => t.capturedAt).sort((a, b) => a.capturedAt < b.capturedAt ? 1 : -1)[0], open = !!this.newsOpen && list.length > 0
    return h('li', { class: 'updates' },
      h('button', { id: 'updates', 'aria-expanded': String(open), disabled: !list.length, on: { click: () => { this.newsOpen = !open; this.list(); $('#updates').focus() } } }, h('span', { class: 'name' }, 'Updated in the last 24 hours'), h('span', { class: 'sum' }, h('b', {}, String(list.length)), ` of ${all.length}`, h('i', { class: 'arrow', 'aria-hidden': 'true' })), h('span', { class: 'note' }, last ? `Last one ${stamp(last.capturedAt)}` : 'No update time recorded yet')),
      open && h('div', { class: 'tanks' }, list.map(t => h('button', { class: 'row up', 'data-new': t.tag, 'aria-pressed': String(t.tag == this.tag), on: { click: () => this.act.tank(t.tag) } }, h('i', { class: 'dot ' + toneOf(t) }), h('span', { class: 'tag' }, t.tag), h('span', { class: 'lv' }, t.siteName), age(t)))))
  }
  list() {
    const { site, tag } = this, keep = $('#sites').scrollTop
    $('#home').setAttribute('aria-pressed', String(!site))
    $('#sites').replaceChildren(this.data.tanks.length ? this.updates() : '', ...this.data.sites.map(s => {
      const own = this.data.tanks.filter(t => t.siteKey == s.key), sum = total(own), open = s.key == site
      return h('li', { class: open ? 'open' : '' },
        h('button', { class: 'site', 'aria-expanded': String(open), 'data-site': s.key, on: { click: () => this.act.site(s.key) } }, h('span', { class: 'name' }, s.name), h('span', { class: 'sum' }, h('b', {}, round(sum.value)), ' m³'), h('span', { class: 'note' }, holdText(sum)), h('span', { class: 'dots', 'aria-hidden': 'true' }, own.map(t => h('i', { class: 'dot ' + toneOf(t) })))),
        open && h('div', { class: 'tanks' }, sumNote(sum) && h('p', { class: 'small' }, `Volume stated for ${sum.stated} of the ${sum.holding} tanks that hold crude.`), groups(own, t => t.module || 'Other').map(([m, list]) => h('div', {}, h('h3', {}, m), list.map(t => h('button', { class: 'row', 'data-tag': t.tag, 'aria-pressed': String(t.tag == tag), on: { click: () => this.act.tank(t.tag) } }, h('i', { class: 'dot ' + toneOf(t) }), h('span', { class: 'tag' }, t.tag), h('span', { class: 'meter' }, h('i', { style: `width:${Math.min(100, Math.max(0, t.pct || 0))}%` })), h('span', { class: 'lv' }, metres(t.levelM)), age(t) || h('span'))))))) }), matchMedia('(max-width:759px)').matches ? h('li', { class: 'key' }, [...$('#legend').children].map(e => e.cloneNode(true))) : '')
    $('#sites').scrollTop = keep
  }
  show(site, tag) { const same = site == this.site && tag == this.tag; this.site = site; if (!same) { const was = this.tag; this.tag = tag; this.list(); document.body.dataset.at = tag ? 'tank' : site ? 'site' : 'map'; if (tag) this.tank(tag); else if (was) this.shut() } }
  shut() { $('#panel').classList.remove('on'); $('#panel').inert = true; this.token++ }

  /** The tank panel: name, status and level always in sight; below them three tabs. A refresh keeps the open tab, the scroll place and the focus. */
  tank(tag, refresh) {
    const t = this.data.tanks.find(x => x.tag == tag), p = $('#panel'), at = this.places[tag]; if (!t) return this.act.close()
    const old = refresh && p.querySelector('.body'), keep = old ? old.scrollTop : 0, focus = old && p.contains(document.activeElement) && document.activeElement.id; if (!old) this.tab = 'overview'; this.token++; this.past = null
    const label = t.stateLabel || (t.reported ? 'Status not stated' : 'Never reported'), rest = (t.stateNote || '').toLowerCase().startsWith(label.toLowerCase()) ? t.stateNote.slice(label.length).replace(/^[\s—–:,-]+/, '') : t.stateNote || '', note = rest && rest[0].toUpperCase() + rest.slice(1)
    const body = h('div', { class: 'body', id: 'tabbody', role: 'tabpanel', tabindex: 0 })
    p.replaceChildren(h('header', {}, h('div', {}, h('h2', {}, tag, at && !at.confirmed && h('sup', { class: 'q', title: 'Place on the map not confirmed' }, '?')), h('p', {}, [t.siteName, t.module, t.unit].filter(Boolean).join(' · '))), h('button', { class: 'x', id: 'panelclose', 'aria-label': 'Close tank panel', on: { click: this.act.close } }, '✕')),
      h('div', { class: 'now' },
        h('p', { class: 'state' }, h('b', { class: 'chip ' + toneOf(t) }, label), note && h('span', {}, note)),
        h('div', { class: 'level' }, h('p', {}, h('b', {}, none(t.levelM) ? BLANK : t.levelM.toFixed(2)), h('span', {}, none(t.shellHeightM) ? ' m' : ` m of ${metres(t.shellHeightM)}`), h('em', {}, none(t.pct) ? 'level not stated' : t.pct + '% full')), h('div', { class: 'meter big' }, h('i', { style: `width:${Math.min(100, Math.max(0, t.pct || 0))}%` })))),
      h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Tank details', on: { keydown: e => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; e.preventDefault(); e.stopPropagation(); const n = (TABS.findIndex(x => x[0] == this.tab) + step + TABS.length) % TABS.length; this.open(t, TABS[n][0]); $('#tab-' + TABS[n][0]).focus() } } },
        TABS.map(([key, text]) => h('button', { role: 'tab', id: 'tab-' + key, 'aria-controls': 'tabbody', on: { click: () => this.open(t, key) } }, text))),
      body)
    if (old && this.tab != 'overview') { body.replaceChildren(...old.childNodes); this.mark(); if (body.querySelector('.wait')) this.open(t, this.tab) } else this.open(t, this.tab)
    p.setAttribute('aria-label', 'Tank ' + tag); p.inert = false; p.classList.add('on'); body.scrollTop = keep; if (focus) document.getElementById(focus)?.focus()
  }
  mark() { for (const [key] of TABS) { const e = $('#tab-' + key), on = key == this.tab; e.setAttribute('aria-selected', String(on)); e.tabIndex = on ? 0 : -1 } $('#tabbody').setAttribute('aria-labelledby', 'tab-' + this.tab) }
  open(t, key) { this.tab = key; this.mark(); const body = $('#tabbody'); body.scrollTop = 0; if (key == 'overview') { this.token++; body.replaceChildren(...this.overview(t)) } else this.history(t, key, body) }

  overview(t) {
    const at = this.places[t.tag], row = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v)), unit = (v, u) => none(v) ? BLANK : `${figure(v)} ${u}`
    const group = (title, cls, side, ...kids) => h('section', { class: 'group ' + cls }, h('h3', {}, title, side), kids)
    return [
      group('Latest watch point', 'watch' + (t.watchPoint ? ' has' : ''), null, h('p', {}, t.reported ? t.watchPoint || 'No watch point on the latest return.' : 'No return has ever been entered for this tank.')),
      group('Crude and free space', 'stock', null, h('dl', {}, row('Crude', t.grade || BLANK), row('Volume', unit(t.m3, 'm³')), row('Barrels', unit(t.bbl, 'bbl')), row('Tonnes', unit(t.t, 't')), row('Free height', metres(t.ullageM)), !t.holding && row('Can receive crude', t.canReceive === true ? 'Yes' : t.canReceive === false ? 'No' : 'Not stated'))),
      t.reported && group('Last update captured', 'captured' + (isFresh(t) ? ' new' : ''), age(t, true), h('dl', {}, row('Saved', t.capturedAt ? stamp(t.capturedAt) : 'Time not recorded'), row('Reading of', date(t.asOfDate)), row('Method', t.readMethod || 'Not stated'), t.enteredBy && h('div', { class: 'long' }, h('dt', {}, 'Entered by'), h('dd', {}, t.enteredBy)))),
      group('Tank and place', 'about', null, h('dl', {}, at?.diameter && row('Across', `${at.diameter} m`), row('Wall height', metres(t.shellHeightM)), row('Place on the map', !at ? 'Not on the map yet' : at.confirmed ? 'Confirmed' : 'Not confirmed')),
        at && !at.confirmed && h('p', { class: 'small' }, h('b', { class: 'q' }, '?'), `The site has not yet checked which tank in ${t.module || 'this group'} is ${t.tag}. The figures belong to ${t.tag}. Its place on the map may be another tank's.`))
    ].filter(Boolean)
  }
  /** The two tabs that come from the tank's past. Both are read together once, so changing between them does not wait. */
  async history(t, key, body) {
    const my = ++this.token; if (!this.past) body.replaceChildren(h('p', { class: 'small wait' }, 'Loading the history'))
    try {
      const past = this.past || await Promise.all([loadHistory(t.tag), loadWatch(t.tag)]); if (my != this.token) return; this.past = past; const [hist, watch] = past
      if (key == 'watch') {
        const items = groupWatchHistory(watch.entries), part = (title, list) => list.length > 0 && [h('h3', {}, `${title} (${list.length})`), h('ol', { class: 'notes' }, list.map(i => h('li', { class: isDone(i) ? '' : 'todoitem' }, h('p', { class: 'when' }, i.days > 1 ? `${date(i.firstDate)} to ${date(i.lastDate)}, ${plural(i.days, 'day')}` : date(i.firstDate), h('b', { class: isDone(i) ? 'done' : 'todo' }, isDone(i) ? 'Done' : 'Open')), h('p', {}, i.text), i.replaced.map(r => h('p', { class: 'small' }, `Earlier on ${date(r.asOfDate)}: ${r.text}`)), i.by && h('p', { class: 'small' }, 'Written by ' + i.by))))]
        body.replaceChildren(...(items.length ? [part('Open', items.filter(i => !isDone(i))), part('Done', items.filter(isDone))].flat().filter(Boolean) : [h('p', {}, 'No watch point has been written for this tank.')]))
      } else body.replaceChildren(hist.issues.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Level'), h('th', {}, 'Volume m³'), h('th', {}, 'Status'))), h('tbody', {}, hist.issues.map(r => h('tr', {}, h('td', {}, date(r.asOfDate)), h('td', {}, metres(r.levelM)), h('td', {}, figure(r.m3)), h('td', {}, r.stateLabel || BLANK))))) : h('p', {}, 'No reading has been entered for this tank.'))
    } catch (e) { if (my == this.token) body.replaceChildren(h('p', {}, 'The history could not be loaded.'), h('button', { class: 'main', on: { click: () => this.open(t, key) } }, 'Try again')) }
  }

  // ── Labels that stand on places in the scene ──
  siteLabel(key, at) {
    const e = h('button', { class: 'pin', tabindex: -1, on: { click: () => this.act.site(key) } }), l = { e, at, kind: 'map', prio: 0, fill: () => { const s = this.data.sites.find(x => x.key == key); l.off = !s; if (s) { const own = this.data.tanks.filter(t => t.siteKey == key), sum = total(own), n = freshOf(own).length; e.replaceChildren(h('b', {}, s.name), h('span', {}, `${round(sum.value)} m³`), h('small', {}, holdText(sum)), n > 0 ? h('em', {}, `${n} `, h('i', { class: 'wide' }, 'updated in 24 h'), h('i', { class: 'slim' }, 'new')) : '') } l.w = 0 } }; this.add(l)
  }
  tankLabel(tag, at, site) {
    const e = h('button', { class: 'flag', tabindex: -1, on: { click: () => this.act.tank(tag) } }), l = { e, at, tag, site, kind: 'tank', prio: 1, fill: () => { const t = this.data.tanks.find(x => x.tag == tag); l.off = !t; if (t) e.replaceChildren(h('i', { class: 'dot ' + toneOf(t) }), h('b', {}, tag, !this.places[tag].confirmed && h('sup', { class: 'q' }, '?')), h('span', {}, none(t.pct) ? BLANK : t.pct + '%'), isFresh(t) ? age(t) : ''); l.w = 0 } }; this.add(l)
  }
  placeLabel(name, at, site) { this.add({ e: h('div', { class: 'place' }, name), at, site, kind: 'place', prio: 2 }) }
  add(l) { this.box.append(l.e); this.labels.push(l); l.on = false; if (this.data) l.fill?.() }
  /** project(at) -> [x, y, distance] on the screen, or null when behind the camera */
  layout(project, { dist, site, tag, W, H }) {
    const placed = [], order = [...this.labels].sort((a, b) => (a.tag && a.tag == tag ? -1 : a.prio) - (b.tag && b.tag == tag ? -1 : b.prio) || (a.kind == 'map' ? (b.first || 0) - (a.first || 0) : (a.d || 0) - (b.d || 0)))       // site names keep one order; one that found no room goes first from then on
    for (const l of order) {
      const want = !l.off && (l.kind == 'map' ? dist > 32e3 : l.site == site && dist < (l.kind == 'tank' ? 12e3 : 16e3) && !(l.kind == 'place' && dist < 500)), s = want && project(l.at); if (!want && l.kind == 'map') l.spot = undefined; let on = !!s && s[0] > -40 && s[0] < W + 40 && s[1] > 0 && s[1] < H + 20
      if (on) {
        l.d = s[2]; if (!l.w) { l.e.classList.add('on'); l.w = l.e.offsetWidth; l.h = l.e.offsetHeight }
        // when names would cover each other, a tank's name moves up on a longer stem and a site's name moves beside its place; the spot it had is tried first, so nothing jumps about
        const box = ([x, up]) => [s[0] + x - l.w / 2 - 2, s[1] - l.h - up - 1, s[0] + x + l.w / 2 + 2, s[1] - up + 1], free = c => { const r = box(c); return !(l.kind == 'map' && c != spots[0] && (r[0] < 0 || r[2] > W)) && !placed.some(q => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]) }
        const spots = l.kind == 'place' ? [[0, 0]] : l.kind == 'map' ? [[0, 14], [l.w / 2 + 12, -l.h / 2], [-l.w / 2 - 12, -l.h / 2], [0, -l.h - 12]] : [0, 1, 2, 3, 4, 5, 6, 7].map(n => [0, 14 + n * (l.h + 4) * .5]), old = spots[l.spot]
        let n = old && free(old) && (!l.spot || l.kind == 'map' || !free(spots[0]) || l.hold-- > 0) ? l.spot : spots.findIndex(free); on = n >= 0; if (!on && l.kind == 'map') l.first = 1
        if (on) { const [x, up] = spots[n]; if (l.spot != n) { l.spot = n; l.hold = 40 } l.e.style.setProperty('--stem', x || up < 0 ? '0px' : up - 2 + 'px'); placed.push(box([x, up])); l.e.style.transform = `translate(${(s[0] + x - l.w / 2).toFixed(1)}px,${(s[1] - l.h - up).toFixed(1)}px)` }
      }
      if (l.on != on || l.e.classList.contains('on') != on) { l.on = on; l.e.classList.toggle('on', on) } if (l.tag) l.e.classList.toggle('sel', l.tag == tag)
    }
  }
}
