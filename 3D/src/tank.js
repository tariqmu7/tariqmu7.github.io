// One tank: three levels of detail, floating roof, see-through wall, status ring.
import * as T from 'three'
import { json, model, picture } from './files.js'
export const TONES = { green: '#1F7238', blue: '#1f6f8b', amber: '#8F6800', grey: '#5a6472', red: '#C22535' }      // = the status colours in style.css (EPROM Style 3)
const RING = { green: '#2fae5d', blue: '#2a9fd0', amber: '#eba21a', grey: '#aeb8c4', red: '#e53935' }              // the same five, brighter so they read on sand
let K, L = {}; const rings = {}
// The beacon of a tank updated in the last 24 hours: a soft column of light and a ring that runs outward. Both in the house lime, no status has that colour.
const GLOW = '#b6f04a', fade = (() => { const c = document.createElement('canvas'); c.width = 1; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, 1, 64); return new T.CanvasTexture(c) })()
const beamMat = new T.MeshBasicMaterial({ color: GLOW, alphaMap: fade, transparent: true, opacity: .6, side: T.DoubleSide, depthWrite: false, fog: false }), waveMat = new T.MeshBasicMaterial({ color: GLOW, transparent: true, side: T.DoubleSide, depthWrite: false, fog: false })
const beamGeo = new T.CylinderGeometry(58, 58, 75, 64, 1, true).translate(0, 37.5, 0), waveGeo = new T.RingGeometry(.94, 1, 96).rotateX(-Math.PI / 2)
function beacon() { const g = new T.Group(), beam = new T.Mesh(beamGeo, beamMat), wave = new T.Mesh(waveGeo, waveMat); beam.renderOrder = wave.renderOrder = 6; wave.position.y = 21; g.add(beam, wave); g.wave = wave; return g }
/** Once per picture: where the running ring is. still = no movement, one steady ring. */
let run = 0; export function pulse(ms, still) { run = still ? .35 : ms / 2600 % 1; waveMat.opacity = .95 * (1 - run); beamMat.opacity = still ? .55 : .5 + .12 * Math.sin(ms / 2600 * Math.PI * 2) }
export async function loadTank() {
  const [k, near, mid, far, shell, inner, roof] = await Promise.all([json('tanks/out/tank.json'), ...['near', 'mid', 'far'].map(n => model(`tanks/out/tank_${n}.glb`)), ...['shell', 'inner', 'roof'].map(n => picture(`tanks/out/tex/${n}.jpg`))]); K = k; const TX = { shell, inner, roof }
  for (const t of [near, mid, far]) t.traverse(o => { if (!o.isMesh) return; const n = o.material.name, p = TX[K.pictures[n]]; if (p) o.material.map = p; o.castShadow = !/glass|status|crude/.test(n); o.receiveShadow = !/glass|crude/.test(n); if (/glass/.test(n)) { o.renderOrder = 4; o.material.depthWrite = false } })
  for (const t in RING) rings[t] = new T.MeshStandardMaterial({ color: RING[t], emissive: RING[t], emissiveIntensity: .35, roughness: .8 }); L = { near, mid, far }; return K
}
export class Tank {
  constructor(place, x, z) { this.place = place; this.g = new T.Group(); this.g.position.set(x, place.base_height, z); this.g.rotation.y = place.turn_deg * Math.PI / 180; this.tone = 'grey'; this.goal = null; this.level = K.lowest_roof; this.open = 0; this.want = 0; this.detail('far') }
  /** level: metres, or null when the sheet states none (roof then rests at its lowest place and no crude is drawn) */
  set(level, tone) { this.goal = level === null || level === undefined ? null : Math.min(Math.max(level, 0), K.wall_height - .4); this.tone = tone in rings ? tone : 'grey'; this.ring(); this.dirty = true }
  detail(w) { if (this.w == w) return false; this.w = w; this.m = L[w].clone(); this.g.clear(); this.g.add(this.m); if (this.glow) this.g.add(this.glow); this.N = {}; for (const n of ['roof', 'crude', 'crude_line', 'glass', 'shell', 'ladder', 'status']) this.N[n] = this.m.getObjectByName(n); this.own = null; this.ring(); this.pose(); return true }
  /** on = its figures were saved in the last 24 hours */
  fresh(on) { if (!on == !this.glow) return; if (on) { this.glow = beacon(); this.g.add(this.glow) } else { this.g.remove(this.glow); this.glow = null } }
  ring() { this.N.status?.traverse(o => { if (o.isMesh) o.material = rings[this.tone] }) }
  pose() {
    const { N, level, open } = this, y = Math.max(level - .2, K.lowest_roof), l = K.ladder, oil = this.goal !== null && level > .02; N.roof.position.y = y
    if (N.ladder) N.ladder.rotation.z = Math.asin(Math.min((l.hinge_y - y - 1.51) / l.length, 1)); N.crude.scale.y = Math.max(level, .01); N.crude_line.position.y = level
    N.glass.visible = open > .02; N.crude.visible = N.crude_line.visible = open > .02 && oil; N.shell.visible = true
    if (open > .02) { if (!this.own) { this.own = []; N.shell.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.renderOrder = 5; this.own.push(o.material) } }) } for (const m of this.own) { m.opacity = 1 - open; m.depthWrite = open < .4; m.colorWrite = open < .98 } }
    else if (this.own && open <= .02) { const w = this.w; this.w = null; this.open = 0; this.detail(w) }                       // back to the shared solid wall (an open wall is only unseen: it still throws the tank's shadow)
  }
  /** true = something moved, so the shadows must be drawn again */
  update(dt, fast) {
    const goal = this.goal ?? 0; let moved = false; if (this.glow) { this.glow.visible = this.open < .02; this.glow.wave.scale.setScalar(58 + 34 * run) }       // an opened tank shows its crude, not its beacon
    if (Math.abs(this.level - goal) > .001) { this.level = fast ? goal : this.level + (goal - this.level) * Math.min(1, dt * 3); if (Math.abs(this.level - goal) < .01) this.level = goal; moved = true }
    if (this.open != this.want) { const s = fast ? 1 : dt / .8; this.open = this.want > this.open ? Math.min(this.want, this.open + s) : Math.max(this.want, this.open - s); moved = true }
    if (moved || this.dirty) { this.pose(); this.dirty = false; return true } return false
  }
}
