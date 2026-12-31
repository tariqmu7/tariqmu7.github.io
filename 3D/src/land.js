// Sky, sea and ground. World axes: x east, y up, z south, metres; the zero point is the middle of the big map.
import * as T from 'three'
import { heights, picture } from './files.js'
export const ZERO = [488000, 3216000], wx = x => x - ZERO[0], wz = y => ZERO[1] - y
export const SUN = new T.Vector3(.75, .95, .6).normalize()
const lin = c => new T.Color(c)
// shared by all shaders. air: 0 = seen from high up (white EPROM page), 1 = down at a site (sky and haze)
export const U = { uTime: { value: 0 }, uAir: { value: 0 }, uHaze: { value: lin('#c9dceb') }, uSun: { value: SUN }, uRes: { value: new T.Vector2(1, 1) }, uHoles: { value: [0, 1, 2, 3].map(() => new T.Vector4(1, 1, 0, 0)) }, uEdge: { value: new T.Vector4() }, uDetail: { value: null }, uWave: { value: waves() }, uFog: { value: 0 } }
const HOLES = `for(int i=0;i<4;i++){vec4 h=uHoles[i]; if(vWp.x>h.x&&vWp.x<h.z&&vWp.z>h.y&&vWp.z<h.w)discard;}`
const EDGE = `float edgeFade(vec3 p){vec2 a=min(p.xz-uEdge.xy,uEdge.zw-p.xz); return smoothstep(0.,1.,clamp(min(a.x,a.y)/7000.,0.,1.));}`

export function sky() {
  const m = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...U, uBlue: { value: lin('#00529B') }, uGreen: { value: lin('#8CC63F') }, uTop: { value: lin('#6fa6d6') }, uPaper: { value: lin('#E6EDF5') } },
    vertexShader: `varying vec3 vD; void main(){vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 vD; uniform vec3 uHaze,uBlue,uGreen,uTop,uPaper; uniform vec2 uRes; uniform float uAir;
      void main(){ vec2 q=gl_FragCoord.xy/uRes; float r=uRes.x/uRes.y;
        vec3 paper=mix(uPaper,uBlue,.16*exp(-2.6*length((q-vec2(.0,.62))*vec2(r*.8,1.)))); paper=mix(paper,uGreen,.24*exp(-2.6*length((q-vec2(1.,.36))*vec2(r*.8,1.))));
        vec3 air=mix(uHaze,uTop,pow(clamp(normalize(vD).y*1.6,0.,1.),.7));
        gl_FragColor=vec4(mix(paper,air,uAir),1.);
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = -10; return m
}
/** Small repeating picture of ripples (slopes in red and green). */
function waves() {
  const N = 256, d = new Uint8Array(N * N * 4), W = []; let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < 26; i++) { const a = r() * 2.2 - 1.1, f = 2 + Math.floor(r() * 15); W.push([Math.round(f * Math.cos(a)), Math.round(f * Math.sin(a)), r() * 6.28, 1 / (1 + f * .35)]) }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, b = 0; for (const [u, v, p, k] of W) { const c = Math.cos((u * x + v * y) / N * 6.28318 + p) * k; const l = Math.hypot(u, v) || 1; a += c * u / l; b += c * v / l } const i = (y * N + x) * 4; d[i] = 128 + a * 26; d[i + 1] = 128 + b * 26; d[i + 3] = 255 }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t
}
export function sea(box, mask, big) {
  const w = box.east - box.west, h = box.north - box.south, g = new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - uv.getY(i))
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uMask: { value: mask } }, defines: big ? { BIG: 1 } : {},
    vertexShader: `varying vec3 vWp; varying vec2 vUv2; void main(){vUv2=uv; vec4 p=modelMatrix*vec4(position,1.); vWp=p.xyz; gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 vWp; varying vec2 vUv2; uniform sampler2D uMask,uWave; uniform float uTime,uAir,uFog; uniform vec3 uSun,uHaze; uniform vec4 uHoles[4],uEdge; ${EDGE}
      vec2 w(float size,vec2 dir){return texture2D(uWave,vWp.xz/size+dir*uTime/size).xy*2.-1.;}
      void main(){
        #ifdef BIG
        ${HOLES}
        #endif
        vec4 s=texture2D(uMask,vUv2); float a=smoothstep(.3,.7,s.r); if(a<.01)discard;
        vec3 V=cameraPosition-vWp; float D=length(V); V/=D; float shore=s.g*2550.;
        float n=1.-smoothstep(200.,2600.,D), m=smoothstep(150.,1500.,D)*(1.-smoothstep(9000.,30000.,D)), f=smoothstep(12000.,60000.,D);
        vec2 k=(w(61.,vec2(3.1,1.7))+w(23.,vec2(-1.3,2.4)))*.20*n+(w(520.,vec2(9.,5.))+w(190.,vec2(-6.,7.)))*.15*m+(w(26000.,vec2(420.,260.))+w(9000.,vec2(-260.,340.)))*.07*f;
        vec3 N=normalize(vec3(k.x,1.,k.y)), R=reflect(-V,N); float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);
        vec3 c=mix(vec3(.035,.30,.33),vec3(.006,.075,.15),smoothstep(0.,1300.,shore)); c*=1.+k.x*1.3-k.y*.7;
        c=mix(c,mix(uHaze,vec3(.16,.38,.67),clamp(R.y*1.7,0.,1.)),fr*.75);
        c+=vec3(1.,.93,.8)*pow(max(dot(R,uSun),0.),140.)*.8*(1.-.75*f);
        float foam=smoothstep(.42,.6,s.r)*(1.-smoothstep(.72,.95,s.r))*smoothstep(-.1,.5,w(90.,vec2(4.,2.)).x+.35*sin(uTime*.7+s.r*9.))*(1.-smoothstep(2500.,7000.,D)); c=mix(c,vec3(.85,.9,.9),foam*.55);
        c=mix(c,uHaze,1.-exp(-uFog*uFog*D*D));
        gl_FragColor=vec4(c,a*mix(.42,.93,smoothstep(0.,600.,shore))*edgeFade(vWp));
        #include <colorspace_fragment>
      }` })); m.position.set(wx(box.west + w / 2), 0, wz(box.south + h / 2)); m.renderOrder = 2; return m
}
/** Adds to a normal material: fine sand close by, soft end of the map, and (big map) no ground where a detailed site is shown. */
export function ground(mat, { holes = false, fade = true } = {}) {
  mat.transparent = fade; mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uHoles: U.uHoles, uEdge: U.uEdge, uDetail: U.uDetail })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform vec4 uHoles[4],uEdge; uniform sampler2D uDetail; ${EDGE}`)
      .replace('#include <map_fragment>', `${holes ? HOLES : ''}
        #include <map_fragment>
        { float D=length(vWp-cameraPosition), k=1.-smoothstep(500.,4500.,D); if(k>0.){ vec3 e=textureLod(uDetail,vec2(.5),12.).rgb, a=texture2D(uDetail,vWp.xz/17.).rgb/e, b=texture2D(uDetail,vWp.zx/131.+.37).rgb/e, c=texture2D(uDetail,vWp.xz/610.+.11).rgb/e; diffuseColor.rgb*=mix(vec3(1.),a*b*mix(vec3(1.),c,.6),k*.85); } }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${fade ? 'gl_FragColor.a*=edgeFade(vWp);' : ''}`)
  }; mat.customProgramCacheKey = () => `ground${holes}${fade}`; return mat
}
export const sampler = (box, H, cell) => (x, z) => {                        // metres above the sea at a world point
  const i = Math.min(Math.max((x - wx(box.west)) / cell - .5, 0), H.w - 1.001), j = Math.min(Math.max((z - wz(box.north)) / cell - .5, 0), H.n - 1.001), a = Math.floor(i), b = Math.floor(j), u = i - a, v = j - b, k = b * H.w + a
  return (H.h[k] * (1 - u) + H.h[k + 1] * u) * (1 - v) + (H.h[k + H.w] * (1 - u) + H.h[k + H.w + 1] * u) * v
}
/** The big map: ground drawn from every 3rd height, but lit from all of them. */
export async function bigMap(box, small) {
  const [H, colour, mask] = await Promise.all([heights('ground/out/map_height.png'), picture('ground/out/map_colour.jpg', { repeat: false }), picture('ground/out/map_sea.png', { repeat: false, colour: false })])
  const c = box.height_m_per_px, W = H.w, N = H.n, step = small ? 5 : 3, I = [], J = []; for (let i = 0; i < W - 1; i += step) I.push(i); I.push(W - 1); for (let j = 0; j < N - 1; j += step) J.push(j); J.push(N - 1)
  const P = new Float32Array(I.length * J.length * 3), V = new Float32Array(I.length * J.length * 2), X = new Uint32Array((I.length - 1) * (J.length - 1) * 6), n = I.length; let k = 0, q = 0
  for (const j of J) for (const i of I) { P[k * 3] = wx(box.west + (i + .5) * c); P[k * 3 + 1] = H.h[j * W + i]; P[k * 3 + 2] = wz(box.north - (j + .5) * c); V[k * 2] = (i + .5) / W; V[k++ * 2 + 1] = (j + .5) / N }
  for (let j = 0; j < J.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; X.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], q); q += 6 }
  const D = new Uint8Array(W * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) { const o = j * W + i, l = H.h[i ? o - 1 : o], r = H.h[i < W - 1 ? o + 1 : o], u = H.h[j ? o - W : o], d = H.h[j < N - 1 ? o + W : o], a = (l - r) / (2 * c), b = (u - d) / (2 * c), s = 127 / Math.sqrt(a * a + b * b + 1); D[o * 4] = 128 + a * s; D[o * 4 + 1] = 128 + s; D[o * 4 + 2] = 128 + b * s; D[o * 4 + 3] = 255 }
  const nm = new T.DataTexture(D, W, N); nm.generateMipmaps = true; nm.minFilter = T.LinearMipmapLinearFilter; nm.magFilter = T.LinearFilter; nm.anisotropy = 4; nm.needsUpdate = true
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.BufferAttribute(V, 2)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(P.length).map((_, i) => i % 3 == 1 ? 1 : 0), 3)); g.setIndex(new T.BufferAttribute(X, 1))
  const land = new T.Mesh(g, ground(new T.MeshStandardMaterial({ map: colour, normalMap: nm, normalMapType: T.ObjectSpaceNormalMap, roughness: 1 }), { holes: true })); land.renderOrder = 0
  U.uEdge.value.set(wx(box.west), wz(box.north), wx(box.east), wz(box.south)); const o = new T.Group(); o.add(land, sea(box, mask, true)); return { group: o, height: sampler(box, H, c) }
}
