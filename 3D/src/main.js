// 3D strategic tanks map. Starts everything, moves between map, site and tank, and draws each picture.
import * as T from 'three'; import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { json } from './files.js'; import { bigMap, sky, SUN, U, wx, wz } from './land.js'; import { loadShared, loadSite } from './site.js'; import { loadTank, pulse } from './tank.js'
import { Flight } from './flight.js'; import { UI } from './ui.js'; import { follow, isFresh, loadPlaces, loadSheet, toneOf } from './data.js'; import { enter } from './source.js'
const canvas = document.querySelector('#scene'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = () => innerWidth < 760, lite = Math.min(screen.width, screen.height) < 700, { min, max, log } = Math
// Which way the camera looks at each site (compass degrees) and how steeply. A site not listed here still works.
const LOOK = { 'ras-badran': [72, 21], 'ras-ghareb': [62, 24], 'ras-shukeir': [40, 24], agrood: [205, 24] }, other = [30, 25]
const app = window.app = { sites: {}, tanks: {}, site: null, tag: null, frames: 0, get moving() { return !!fly?.run } }
const ui = new UI({ home: () => go(null), site: k => go(k), tank: t => go(app.byTag[t]?.siteKey, t), close: () => { if (app.tag) go(app.site) ; else if (app.site) go(null) }, zoom: f => fly.fly({ ...fly.v, dist: min(max(fly.v.dist * f, 70), fly.c.maxDistance) }), north: () => fly.fly({ ...fly.v, az: 0 }) })
let r, cam, scene, world, sun, fly, map, G, PL, W = 1, H = 1, off = [0, 0], shadow = null

const step = (a, b, x) => { const t = min(max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }, airAt = d => 1 - step(log(16e3), log(75e3), log(d)), stretch = d => 1 + 1.5 * (1 - airAt(d))
/** The part of the screen that no panel covers: [width, height, shift right, shift down]. */
function free() { const rail = document.querySelector('#rail').getBoundingClientRect(), p = document.querySelector('#panel').getBoundingClientRect(); if (small()) { const sheet = app.tag ? p.height : rail.height; return [W, H - sheet - 84, 0, (84 - sheet) / 2] } const a = rail.right, b = app.tag ? p.width + 16 : 0; return [W - a - b, H, (a - b) / 2, 0] }
const fit = (across, up) => { const [w, h] = free(), t = Math.tan(cam.fov * Math.PI / 360); return max(across / 2 / (t * w / H), up / 2 / (t * h / H)) }       // distance at which this many metres fill the free part
function view() {
  if (app.tag && app.tanks[app.tag]) { const o = app.tanks[app.tag], k = LOOK[app.site] || other; return { x: o.world.x, z: o.world.z, dist: fit(168, 128), az: k[0] + 14, pitch: 16, lift: 6 } }
  if (app.site && G.areas[app.site]) { const t = G.areas[app.site].tanks, X = t.map(a => wx(a.x)), Z = t.map(a => wz(a.y)), k = LOOK[app.site] || other, a = k[0] * Math.PI / 180, x = (min(...X) + max(...X)) / 2, z = (min(...Z) + max(...Z)) / 2, s = t.map((_, i) => (X[i] - x) * Math.cos(a) + (Z[i] - z) * Math.sin(a)), f = t.map((_, i) => (X[i] - x) * Math.sin(a) - (Z[i] - z) * Math.cos(a)), wide = 2 * max(...s.map(Math.abs)), deep = 2 * max(...f.map(Math.abs)); return { x, z, dist: fit(wide * 1.08 + 330, 700) + deep / 3, az: k[0], pitch: k[1], lift: 0 } }
  // whole map: turned so the Gulf runs across a wide screen, and just far enough that every site stands clear of the panels
  const [w, h] = free(), tall = small() || w < h, az = tall ? 0 : 44, pitch = tall ? 62 : 48, at = Object.values(G.areas).filter(a => a.tanks).map(a => [wx((a.west + a.east) / 2), wz((a.south + a.north) / 2)]), a = az * Math.PI / 180, b = pitch * Math.PI / 180, q = at.map(([x, z]) => [x * Math.cos(a) + z * Math.sin(a), x * Math.sin(a) - z * Math.cos(a)]), t = Math.tan(cam.fov * Math.PI / 360) * 2 / H
  const span = (c, f, d) => { const v = q.map(([x, y]) => { const k = d + (y - f) * Math.cos(b); return [(x - c) / k / t, (y - f) * Math.sin(b) / k / t] }), X = v.map(i => i[0]), Y = v.map(i => i[1]); return [min(...X), max(...X), min(...Y), max(...Y)] }
  let c = 0, f = 0, d = 3e5; for (let i = 0; i < 30; i++) { const m = span(c, f, d), px = d * t; c += (m[0] + m[1]) / 2 * px; f += (m[2] + m[3]) / 2 * px / Math.sin(b); d *= .5 + .5 * max((m[1] - m[0]) / (w - (tall ? 120 : 260)), (m[3] - m[2]) / (h - (tall ? 120 : 420))); d = max(d, 1.5e5) }       // never closer than this: a person with one site also starts from the map
  const k = d > 1.5e5 ? 1 : .6       // one site alone: look a little towards the middle of the map, not over its edge
  return { x: k * (c * Math.cos(a) + f * Math.sin(a)), z: k * (c * Math.sin(a) - f * Math.cos(a)), dist: d, az, pitch, lift: 0 }
}
async function go(site, tag = null) {
  if (tag && !app.tanks[tag]) { app.site = site || null; app.tag = tag; ui.show(app.site, tag); if (G.areas[site]) fly.fly(view()); return }       // figures but no place yet
  app.site = site || null; app.tag = tag; ui.show(app.site, app.tag); sizes(); for (const t in app.tanks) app.tanks[t].want = t == tag ? 1 : 0; if (site) need(site, false, true); fly.fly(view())
}
/** Loads a site's detail once; calling again is free. */
function need(key, quiet, again) {                                             // quiet: fetched ahead, nobody is waiting. again: asked by a click, so a failed site is tried once more
  if (!G.areas[key]?.tanks) return Promise.resolve(); const s = app.sites[key] ||= { state: 'wait' }; if (s.failed && !again) return Promise.resolve(); s.failed = false; if (!quiet && s.state != 'ready') { s.asked = true; ui.busy(app.byKey[key]?.name) }
  return s.job ||= loadSite(key, G.areas[key], PL, lite).then(async q => {
    q.group.visible = false; world.add(q.group); for (const o of q.tanks) { const tag = Object.keys(app.places).find(t => app.places[t].module == o.module && app.places[t].number == o.place.number); if (tag) { app.tanks[tag] = o; o.tag = tag; ui.tankLabel(tag, new T.Vector3(o.world.x, o.world.y + 24, o.world.z), key) } }
    for (const l of q.labels) ui.placeLabel(l.name, l.at, key); r.initTexture(q.colour); q.group.visible = true; try { await r.compileAsync(q.group, cam, scene) } catch { } q.group.visible = false; Object.assign(s, q, { state: 'ready' }); figures(); if (app.tag && app.tanks[app.tag]?.site == key) { app.tanks[app.tag].want = 1; fly.fly(view()) } shadow = null; if (app.site == key || s.asked) ui.busy(null)
  }).catch(e => { console.error(e); s.job = null; s.state = 'wait'; s.failed = true; ui.busy(null); if (s.asked) { const b = document.querySelector('#busy'); b.hidden = false; b.textContent = `${app.byKey[key]?.name || key} could not be loaded. Click the site to try again.` } })
}
/** New figures (first load, or a changed sheet): the list, the labels, the roofs and the rings all follow. */
function figures() { for (const tag in app.tanks) { const t = app.byTag[tag]; app.tanks[tag].set(t ? t.levelM : null, toneOf(t)); app.tanks[tag].fresh(isFresh(t)) } }
app.apply = sheet => { app.sheet = sheet; app.byTag = Object.fromEntries(sheet.tanks.map(t => [t.tag, t])); app.byKey = Object.fromEntries(sheet.sites.map(s => [s.key, s])); ui.sheet(sheet, app.places); figures(); if ((app.tag && !app.byTag[app.tag]) || (app.site && !app.byKey[app.site])) go(null) }

function sizes() { W = innerWidth; H = innerHeight; if (!r) return; r.setSize(W, H, false); cam.aspect = W / H; const b = r.getDrawingBufferSize(new T.Vector2()); U.uRes.value.copy(b) }
function shadows(d) {                                                       // the sun's shadow box follows what is being looked at, and is only drawn again when needed
  const S = d < 700 ? 230 : d < 1800 ? 900 : 2300, c = fly.c.target; if (d > 12e3) return; if (shadow && shadow.S == S && shadow.c.distanceTo(c) < S * .3) return
  shadow = { S, c: c.clone() }; sun.position.copy(c).addScaledVector(SUN, 4000); sun.target.position.copy(c); Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 100, far: 8000 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = S > 1000 ? .8 : .25; r.shadowMap.needsUpdate = true
}
const V = new T.Vector3(), project = at => { V.set(at.x, at.y * world.scale.y, at.z).applyMatrix4(cam.matrixWorldInverse); if (V.z > -1) return null; const d = -V.z; V.applyMatrix4(cam.projectionMatrix); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H, d] }
let last = 0, slow = 0, quality = 0, spun = 0
function frame(now) {
  requestAnimationFrame(frame); const gap = now - last; if (gap < 1) return; const dt = min(gap / 1000, .1); last = now; app.frames++
  if (W != innerWidth || H != innerHeight) { sizes(); if (!fly.run) fly.fly(view()) }
  fly.step(dt, stretch); const d = fly.v.dist, air = airAt(d), y = stretch(d); world.scale.y = y; U.uAir.value = air; U.uTime.value += still ? 0 : dt; scene.fog.density = U.uFog.value = 2.6e-5 * air
  const above = max(cam.position.y - fly.groundAt(cam.position.x, cam.position.z) * y, 3); cam.near = min(max(.4, min(d * .05, above * .3)), 4000); cam.far = 9e4 + d * 3
  const [, , sx, sy] = free(), e = still ? 1 : 1 - Math.exp(-dt * 4); off[0] += (-sx - off[0]) * e; off[1] += (-sy - off[1]) * e; cam.setViewOffset(W, H, off[0], off[1], W, H); cam.updateMatrixWorld()
  // which site is in front of us
  let here = null; for (const k in G.areas) { const a = G.areas[k]; if (a.tanks && app.byKey[k] && Math.hypot(fly.v.x - wx((a.west + a.east) / 2), fly.v.z - wz((a.south + a.north) / 2)) < 13e3) here = k }
  if (!fly.run) { if (here && d < 26e3) { need(here); if (app.site != here) { app.site = here; app.tag = null; ui.show(here, null) } } else if (d > 6e4 && app.site) { app.site = app.tag = null; ui.show(null, null); for (const t in app.tanks) app.tanks[t].want = 0 } }
  pulse(now, still); let hole = 0, moved = false; for (const k in app.sites) { const s = app.sites[k]; if (s.state != 'ready') continue; const a = Math.hypot(cam.position.x - s.group.position.x, cam.position.z - s.group.position.z), on = s.group.visible = d < 7e4 && a < 1.1e5; if (on && hole < 4) U.uHoles.value[hole++].copy(s.hole); if (!on) continue
    for (const o of s.tanks) { const q = V.set(o.world.x, o.world.y * y, o.world.z).distanceTo(cam.position), w = q < (lite ? 260 : 620) ? 'near' : q < 2600 ? 'mid' : 'far'; if (o.detail(w)) moved = true; if (o.update(dt, still)) moved = true } if (s.wires) s.wires.visible = d < 2500; if (s.key == 'ras-shukeir' || s.spin) { if (!still && now - spun > 30) { s.spin(now / 1000); spun = now } } }
  while (hole < 4) U.uHoles.value[hole++].set(1, 1, 0, 0)
  if (moved && d < 12e3) r.shadowMap.needsUpdate = true; shadows(d); r.render(scene, cam); ui.layout(project, { dist: d, site: here, tag: app.tag, W, H }); app.dist = d
  document.querySelector('#needle').style.transform = `rotate(${-fly.v.az}deg)`
  if (!fly.run && !document.hidden) { slow = gap > 42 ? slow + 1 : max(0, slow - .5); if (slow > 45 && quality < 2) { quality++; slow = 0; r.setPixelRatio(min(devicePixelRatio, quality == 1 ? 1 : .75)); sizes() } }       // slow computer: a little less sharp instead of jerky
}
// a click on a tank itself (not a drag) opens it; a click on empty ground closes nothing
function clicks() {
  const ray = new T.Raycaster(), hit = e => { const m = new T.Vector2(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(m, cam); let best = null, near = 1e9; for (const t in app.tanks) { const o = app.tanks[t]; if (!app.byTag[t] || !app.sites[o.site].group?.visible) continue; const y = world.scale.y, b = new T.Vector3(o.world.x, (o.world.y + 9) * y, o.world.z), p = ray.ray.intersectSphere(new T.Sphere(b, 57), new T.Vector3()); if (p) { const top = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -(o.world.y + 9) * y), new T.Vector3()), q = p.distanceTo(cam.position); if (top && Math.hypot(top.x - b.x, top.z - b.z) < 62 && q < near) { near = q; best = t } } } return best }
  let down; canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY] }); canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6 && fly.v.dist < 12e3) { const t = hit(e); if (t && t != app.tag) go(app.byTag[t].siteKey, t) } down = null })
  canvas.addEventListener('pointermove', e => { if (!e.buttons && fly.v.dist < 12e3) canvas.style.cursor = hit(e) ? 'pointer' : 'grab' })
}
async function start() {
  let done = 0, base = 0; const all = 6, tick = p => p.then(v => { ui.progress(base + (1 - base) * ++done / all, done < 3 ? 'Loading the map' : 'Loading the tanks'); return v })
  try { r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) } catch { throw new Error('This browser cannot show 3D. Please open the page in Edge or Chrome.') }
  r.setPixelRatio(min(devicePixelRatio, lite ? 1.5 : 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false; cam = new T.PerspectiveCamera(38, 1, 1, 1e6); scene = new T.Scene(); scene.fog = new T.FogExp2('#c9dceb', 0); world = new T.Group(); scene.add(sky(), world); canvas.addEventListener('webglcontextlost', () => location.reload())
  scene.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; scene.environmentIntensity = .3; sun = new T.DirectionalLight('#fff3e0', 2.1); sun.position.copy(SUN); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 2048 : 4096); sun.shadow.bias = -.0004; scene.add(sun, sun.target, new T.HemisphereLight('#dcebff', '#b99f80', .75))
  await enter(x => { base = .7; ui.progress(x * base, 'Loading the map') })
  const g = tick(json('ground/out/ground.json')); let sheet; [G, PL, app.places, sheet] = await Promise.all([g, json('tanks/out/placing.json'), loadPlaces(), tick(loadSheet()), tick(loadTank()), tick(loadShared()), tick(g.then(q => bigMap(q.areas.map, lite))).then(m => { map = m })])
  for (const t in app.places) { const m = PL[app.places[t].module], p = m?.tanks.find(a => a.number == app.places[t].number), a = p && G.areas[m.site].tanks.find(q => Math.hypot(q.x - p.x, q.y - p.y) < 30); app.places[t].diameter = a?.diameter_m }
  world.add(map.group); ui.credit(G.credit); for (const k in G.areas) if (G.areas[k].tanks) { const t = G.areas[k].tanks, x = wx(t.reduce((s, a) => s + a.x, 0) / t.length), z = wz(t.reduce((s, a) => s + a.y, 0) / t.length); ui.siteLabel(k, new T.Vector3(x, map.height(x, z) + 300, z)) }
  fly = app.fly = new Flight(cam, canvas, (x, z) => { for (const k in app.sites) { const s = app.sites[k]; if (s.hole && x > s.hole.x && x < s.hole.z && z > s.hole.y && z < s.hole.w) return max(s.height(x, z), 0) } return max(map.height(x, z), 0) }, still)
  sizes(); app.apply(sheet); ui.show(null, null); document.body.dataset.at = 'map'; const v = view(); fly.c.maxDistance = max(v.dist * 1.35, 4e5); off = [-free()[2], -free()[3]]; fly.v = { ...v, dist: still ? v.dist : v.dist * 1.22, az: v.az - (still ? 0 : 14) }; await r.compileAsync(scene, cam); clicks(); requestAnimationFrame(frame); tick(Promise.resolve()); ui.ready(); fly.fly(v); app.r = r; app.go = go; app.ready = true; follow(app.apply); app.tick = () => { if (ui.tick()) figures() }; setInterval(app.tick, 30e3)       // times grow older; after 24 hours a tank's mark goes by itself
  if (!lite) setTimeout(async () => { for (const s of sheet.sites) { while (fly.run) await new Promise(q => setTimeout(q, 300)); await need(s.key, true) } app.all = true }, 2500)       // fetch the sites quietly, so the first flight is smooth
}
start().catch(e => { console.error(e); ui.fail(e.plain || /3D/.test(e.message) ? e.message : 'The map could not be loaded. Check the connection and try again.') })
