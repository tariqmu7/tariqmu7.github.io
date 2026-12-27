// Every file of the scene comes through here. source.js knows where it lies: a folder (sample) or the locked files (web).
import * as T from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { file } from './source.js'
const gltf = new GLTFLoader()
export const json = async p => (await file(p)).json()
export const model = async p => (await gltf.parseAsync(await (await file(p)).arrayBuffer(), '')).scene
const bitmap = async p => createImageBitmap(await (await file(p)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
export async function picture(p, { repeat = true, colour = true } = {}) {
  const t = new T.Texture(await bitmap(p)); t.flipY = false; t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; return t
}
/** Height picture -> metres, row 0 = north. */
export async function heights(p) {
  const im = await bitmap(p), c = new OffscreenCanvas(im.width, im.height).getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0)
  const d = c.getImageData(0, 0, im.width, im.height).data, h = new Float32Array(im.width * im.height); for (let i = 0; i < h.length; i++) h[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 20 - 100
  return { h, w: im.width, n: im.height }
}
