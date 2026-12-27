// The camera: smooth flights (van Wijk and Nuij path: rise, travel, come down) and free movement by mouse or finger.
import * as T from 'three'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
const R = Math.PI / 180, { sqrt, log, exp, cosh, sinh, tanh, abs } = Math
function path(a, b) {
  const rho = 1.25, r2 = rho * rho, dx = b.x - a.x, dz = b.z - a.z, D = sqrt(dx * dx + dz * dz), w0 = a.dist, w1 = b.dist
  if (D < w1 * .01) { const S = log(w1 / w0) / rho; return { S: abs(S), at: t => [a.x + dx * t, a.z + dz * t, w0 * exp(rho * t * S)] } }
  const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * D * D) / (2 * w0 * r2 * D), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * D * D) / (2 * w1 * r2 * D), r0 = log(sqrt(b0 * b0 + 1) - b0), r1 = log(sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / rho
  return { S, at: t => { const s = t * S, c = cosh(r0), u = w0 / (r2 * D) * (c * tanh(rho * s + r0) - sinh(r0)); return [a.x + u * dx, a.z + u * dz, w0 * c / cosh(rho * s + r0)] } }
}
export class Flight {
  /** view = { x, z, dist, az (compass direction looked at), pitch (degrees down), lift (metres above ground) } */
  constructor(cam, dom, groundAt, still) {
    this.cam = cam; this.groundAt = groundAt; this.still = still; this.v = { x: 0, z: 0, dist: 3e5, az: 0, pitch: 50, lift: 0 }; this.run = null; const c = this.c = new OrbitControls(cam, dom)
    Object.assign(c, { enableDamping: true, dampingFactor: .09, screenSpacePanning: false, zoomToCursor: true, minDistance: 70, maxDistance: 4.2e5, rotateSpeed: .55, zoomSpeed: 1.1 })
    const stop = () => { if (this.run) { this.run = null; this.place(1); this.done?.() } }; dom.addEventListener('pointerdown', stop); dom.addEventListener('wheel', stop, { passive: true }); dom.addEventListener('contextmenu', e => e.preventDefault())
  }
  read(k) { const o = this.cam.position.clone().sub(this.c.target), d = o.length(); this.v = { x: this.c.target.x, z: this.c.target.z, dist: d, az: Math.atan2(-o.x, o.z) / R, pitch: Math.asin(o.y / d) / R, lift: this.v.lift } }
  fly(to, done) {
    this.done = done; const from = { ...this.v }; let turn = ((to.az - from.az + 540) % 360) - 180; const p = path(from, to), time = this.still ? 0 : Math.min(5.5, Math.max(1.1, p.S * .85)); this.run = { p, from, to, turn, time, t: 0 }
  }
  place(k) {
    const v = this.v, y = this.groundAt(v.x, v.z) * k + v.lift; this.c.target.set(v.x, y, v.z); const c = Math.cos(v.pitch * R) * v.dist
    this.cam.position.set(v.x - Math.sin(v.az * R) * c, y + Math.sin(v.pitch * R) * v.dist, v.z + Math.cos(v.az * R) * c); this.cam.lookAt(this.c.target)
  }
  /** k(dist) = how much the heights are stretched at this distance */
  step(dt, k) {
    const r = this.run
    if (r) {
      r.t = r.time ? Math.min(1, r.t + Math.min(dt, .05) / r.time) : 1; const t = r.t, e = t * t * t * (t * (t * 6 - 15) + 10), [x, z, d] = r.p.at(e), f = r.from, o = r.to
      this.v = { x, z, dist: d, az: f.az + r.turn * e, pitch: f.pitch + (o.pitch - f.pitch) * e, lift: f.lift + (o.lift - f.lift) * e }; this.place(k(d)); if (t >= 1) { this.v = { ...o }; this.place(k(o.dist)); this.run = null; this.done?.() }
    } else {
      const c = this.c, d = this.cam.position.distanceTo(c.target); c.maxPolarAngle = (d > 4e4 ? 66 : 86) * R; c.update(); const x = Math.min(Math.max(c.target.x, -88e3), 88e3) - c.target.x, z = Math.min(Math.max(c.target.z, -122e3), 122e3) - c.target.z
      const y = (this.groundAt(c.target.x + x, c.target.z + z) * k(d) + this.v.lift - c.target.y) * Math.min(1, dt * 6), m = new T.Vector3(x, y, z); c.target.add(m); this.cam.position.add(m)
      const low = this.groundAt(this.cam.position.x, this.cam.position.z) * k(d) + 4; if (this.cam.position.y < low) this.cam.position.y = low; this.cam.lookAt(c.target); this.read()
    }
  }
}
