// One site in full detail: ground, sea, bunds, yards, landmarks, houses, pylons, wind turbines and its tanks.
import * as T from 'three'
import { heights, json, model, picture } from './files.js'
import { part, release } from './source.js'
import { ground, sampler, sea, U, wx, wz } from './land.js'
import { Tank } from './tank.js'
const LM = { building: 'facade', building2: 'facade', house: 'facade', roofing: 'roofing', track: 'track', road: 'asphalt', street: 'asphalt', asphalt: 'asphalt', stone: 'stone', ruin: 'stone' }, R = Math.PI / 180
const TX = {}; let props
export async function loadShared() {
  const one = async (k, p) => { TX[k] = await picture(p) }
  await Promise.all([...['stone', 'gravel', 'sand', 'asphalt'].map(k => one(k, `tanks/out/tex/${k}.jpg`)), ...['facade', 'roofing', 'track'].map(k => one(k, `landmarks/out/tex/${k}.jpg`)), model('landmarks/out/props.glb').then(p => { props = p })]); U.uDetail.value = TX.sand
}
const inside = (x, y, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) != (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c }
function dress(q) { q.traverse(o => { if (!o.isMesh) return; const n = o.material.name, flat = /^(road|street|track)$/.test(n); if (TX[LM[n]]) o.material.map = TX[LM[n]]; o.receiveShadow = true; o.castShadow = !flat && n != 'asphalt'; if (flat) Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) }); return q }
const rest = () => new Promise(r => setTimeout(r))                                 // lets the picture move on between heavy steps
export async function loadSite(key, box, modules, small) {
  const g = new T.Group(), mods = Object.entries(modules).filter(([, m]) => m.site == key), mx = box.west + (box.east - box.west) / 2, my = box.south + (box.north - box.south) / 2, X = wx(mx), Z = wz(my); g.position.set(X, 0, Z)
  await part(key); const [H, colour, mask, land, D, parts] = await Promise.all([heights(`ground/out/${key}_height.png`), picture(`ground/out/${key}_colour.jpg`, { repeat: false }), picture(`ground/out/${key}_sea.png`, { repeat: false, colour: false }), model(`landmarks/out/landmarks_${key}.glb`), json(`landmarks/out/places_${key}.json`), Promise.all(mods.map(async ([k]) => [await model(`tanks/out/site_${k}.glb`), await model(`landmarks/out/yard_${k}.glb`)]))])
  const c = box.height_m_per_px, W = H.w, N = H.n, P = new Float32Array(W * N * 3), V = new Float32Array(W * N * 2)
  for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) { const k = j * W + i, x = box.west + (i + .5) * c, y = box.north - (j + .5) * c; let h = H.h[k]; for (const [, m] of mods) if (inside(x, y, m.lower_terrain_inside)) h -= 14; if (!i || !j || i == W - 1 || j == N - 1) h -= 120; P[k * 3] = x - mx; P[k * 3 + 1] = h; P[k * 3 + 2] = my - y; V[k * 2] = (i + .5) / W; V[k * 2 + 1] = (j + .5) / N }
  await rest(); const nor = new Float32Array(W * N * 3); for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) { const k = j * W + i, a = (H.h[i ? k - 1 : k] - H.h[i < W - 1 ? k + 1 : k]) / (2 * c), b = (H.h[j ? k - W : k] - H.h[j < N - 1 ? k + W : k]) / (2 * c), s = 1 / Math.sqrt(a * a + b * b + 1); nor[k * 3] = a * s; nor[k * 3 + 1] = s; nor[k * 3 + 2] = b * s }
  const at = { position: new T.BufferAttribute(P, 3), uv: new T.BufferAttribute(V, 2), normal: new T.BufferAttribute(nor, 3) }, mat = ground(new T.MeshStandardMaterial({ map: colour, roughness: 1 })), Q = 6   // 36 tiles: the ones behind the camera are not drawn
  for (let v = 0; v < Q; v++) for (let u = 0; u < Q; u++) {
    const i0 = Math.floor(u * (W - 1) / Q), i1 = Math.floor((u + 1) * (W - 1) / Q), j0 = Math.floor(v * (N - 1) / Q), j1 = Math.floor((v + 1) * (N - 1) / Q), X6 = new Uint32Array((i1 - i0) * (j1 - j0) * 6), b = new T.Box3(), p = new T.Vector3(); let n = 0
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const a = j * W + i; X6[n++] = a; X6[n++] = a + W; X6[n++] = a + 1; X6[n++] = a + 1; X6[n++] = a + W; X6[n++] = a + W + 1; b.expandByPoint(p.fromArray(P, a * 3)) } b.expandByPoint(p.fromArray(P, (j1 * W + i1) * 3))
    const q = new T.BufferGeometry(); for (const k in at) q.setAttribute(k, at[k]); q.setIndex(new T.BufferAttribute(X6, 1)); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new T.Sphere()); const t = new T.Mesh(q, mat); t.receiveShadow = true; g.add(t)
  }
  await rest(); const cut = 45, w = sea({ west: box.west + cut, east: box.east - cut, south: box.south + cut, north: box.north - cut }, mask, false), uv = w.geometry.attributes.uv, f = cut / (box.east - box.west); for (let i = 0; i < 4; i++) uv.setXY(i, f + uv.getX(i) * (1 - 2 * f), f + uv.getY(i) * (1 - 2 * f)); w.position.sub(g.position); g.add(w)
  const sat = ground(new T.MeshStandardMaterial({ map: colour, roughness: 1 }), { fade: false }), tanks = []
  mods.forEach(([k, m], i) => { for (const [n, q] of parts[i].entries()) {
      if (n) dress(q); else q.traverse(o => { if (!o.isMesh) return; const a = o.material.name; o.receiveShadow = true; o.castShadow = a != 'sat'; if (a == 'sat') o.material = sat; else if (m.ground_pictures[a]) o.material.map = TX[m.ground_pictures[a]] })
      q.position.set(m.origin[0] - mx, 0, my - m.origin[1]); g.add(q) }
    for (const t of m.tanks) { const o = new Tank(t, t.x - mx, my - t.y); o.module = k; o.site = key; o.world = new T.Vector3(wx(t.x), t.base_height, wz(t.y)); g.add(o.g); tanks.push(o) } })
  g.add(dress(land)); await rest()
  const many = (name, list, put, col, shadow = true) => { if (!list.length) return []; const all = []; props.getObjectByName(name).traverse(o => { if (!o.isMesh) return; const m = new T.InstancedMesh(o.geometry, o.material, list.length), d = new T.Object3D(); if (TX[LM[o.material.name]]) o.material.map = TX[LM[o.material.name]]; list.forEach((e, i) => { d.position.set(e[0], e[2], -e[1]); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); put(d, e); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (col) m.setColorAt(i, new T.Color(col(e))) }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); g.add(m); all.push(m) }); return all }
  const houses = small ? D.houses.slice(0, Math.ceil(D.houses.length * .25)) : D.houses; for (let k = 1; k < 6; k++) many('house' + k, houses.filter(h => h[6] == k), (d, h) => { d.scale.set(h[3], 1, h[4]); d.rotation.y = h[5] * R }, h => '#' + h[7])
  for (const b of [0, 1]) many(b ? 'pylon500' : 'pylon', D.pylons.filter(p => p[4] == b), (d, p) => { d.rotation.y = p[3] * R }); many('turbine', D.turbines, d => { d.rotation.y = 115 * R })
  const blade = turn => (d, t) => { d.rotation.order = 'YXZ'; d.rotation.set(t[0] + turn, 115 * R, 0); d.position.x += 4.2 * Math.cos(115 * R); d.position.z -= 4.2 * Math.sin(115 * R); d.position.y += 62 }, rotors = many('rotor', D.turbines, blade(0), null, false)
  let wires; if (!small && D.spans.length) {
    const S = []; for (const [i, j] of D.spans) { const a = D.pylons[i], b = D.pylons[j], arms = a[4] && b[4] ? [[33.4, 11.5], [33.4, 0]] : [[26.4, 6.5], [32.4, 7.5], [38.4, 5.5]], e = (p, x, h) => [p[0] + x * Math.cos(p[3] * R), p[2] + h, -(p[1] + x * Math.sin(p[3] * R))], flip = Math.cos((a[3] - b[3]) * R) < 0 ? -1 : 1
      for (const [h, x] of arms) for (const s of x ? [-1, 1] : [1]) { const A = e(a, s * x, h), B = e(b, s * flip * x, h), l = Math.hypot(A[0] - B[0], A[2] - B[2]), sag = l * l / 9000; for (let t = 0; t < 10; t++) for (const u of [t / 10, (t + 1) / 10]) S.push(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - 4 * sag * u * (1 - u), A[2] + (B[2] - A[2]) * u) } }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(S, 3)); wires = new T.LineSegments(q, new T.LineBasicMaterial({ color: '#5d6468', transparent: true, opacity: .2 })); g.add(wires)
  }
  const d = new T.Object3D(); const spin = time => { for (const m of rotors) { D.turbines.forEach((e, i) => { d.position.set(e[0], e[2], -e[1]); blade(time * (.8 + i % 5 * .06))(d, e); d.updateMatrix(); m.setMatrixAt(i, d.matrix) }); m.instanceMatrix.needsUpdate = true } }
  release(key); return { key, group: g, tanks, mask, colour, height: sampler(box, H, c), wires, spin, hole: new T.Vector4(X - 12000 + cut, Z - 12000 + cut, X + 12000 - cut, Z + 12000 - cut), labels: D.labels.map(l => ({ name: l.name, at: new T.Vector3(X + l.x, l.z, Z - l.y) })) }
}
