import * as THREE from 'three'
import { MANDALAY_HILL_CONFIG } from './config.js'
import { fbm2D, ridged2D, smoothstep, seededRng } from '../shan-yoma/noise.js'
import { sampleMandalayHillSurface } from './road.js'

const BOUNDS = MANDALAY_HILL_CONFIG.bounds
const SEED = MANDALAY_HILL_CONFIG.seed
const EXC = MANDALAY_HILL_CONFIG.exclusions
const H_SCALE = MANDALAY_HILL_CONFIG.hillHeight / 62.0

function rectExclusionMask (x, z, exc) {
  const dx = Math.max(0, Math.abs(x - exc.x) - exc.halfW)
  const dz = Math.max(0, Math.abs(z - exc.z) - exc.halfD)
  const d = Math.hypot(dx, dz)
  return smoothstep(0, exc.blend, d)
}

/**
 * Natural elongated & multi-ridged Mandalay Hill heightfield, strictly clearing
 * Royal Teak Monastery & Kuthodaw Pagoda courtyards so they sit at flat y=0.
 */
export function rawMandalayHillHeight (x, z) {
  if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) {
    return 0
  }

  const wEdge = smoothstep(BOUNDS.minX, BOUNDS.minX + 38, x)
  const eEdge = smoothstep(BOUNDS.maxX, BOUNDS.maxX - 42, x)
  const nEdge = smoothstep(BOUNDS.minZ, BOUNDS.minZ + 40, z)
  const sEdge = smoothstep(BOUNDS.maxZ, BOUNDS.maxZ - 42, z)
  const borderMask = wEdge * eEdge * nEdge * sEdge
  if (borderMask <= 0.001) return 0

  const sanctuaryMask =
    rectExclusionMask(x, z, EXC.monastery) * rectExclusionMask(x, z, EXC.kuthodaw)
  if (sanctuaryMask <= 0.001) return 0

  const summitMassif = 61.5 * Math.exp(-(((x - 206) / 64) ** 2 + ((z + 1224) / 52) ** 2))
  const westShoulder = 52.0 * Math.exp(-(((x - 142) / 54) ** 2 + ((z + 1202) / 48) ** 2))
  const westMidRidge = 34.5 * Math.exp(-(((x - 84) / 48) ** 2 + ((z + 1174) / 50) ** 2))
  const northCrag = 56.5 * Math.exp(-(((x - 166) / 62) ** 2 + ((z + 1256) / 40) ** 2))
  const centralSpine = 46.0 * Math.exp(-(((x - 182) / 76) ** 2 + ((z + 1146) / 68) ** 2))
  const eastCliff = 49.0 * Math.exp(-(((x - 248) / 48) ** 2 + ((z + 1192) / 58) ** 2))
  const southSpur = 26.5 * Math.exp(-(((x - 186) / 88) ** 2 + ((z + 1062) / 64) ** 2))

  const baseShape = Math.max(
    summitMassif,
    westShoulder,
    westMidRidge,
    northCrag,
    centralSpine,
    eastCliff,
    southSpur
  )

  const relief = smoothstep(4, 38, baseShape)
  const ridgeDetail = ridged2D(x * 0.0095, z * 0.0095, 4, 2.08, 0.52, SEED + 17)
  const broadVar = fbm2D(x * 0.011, z * 0.011, 3, 2.0, 0.5, SEED + 43)
  const microVar = fbm2D(x * 0.036, z * 0.036, 3, 2.1, 0.48, SEED + 89)

  // Carve subtle natural gullies along NE & SW ravines
  const neGully = 5.5 * Math.exp(-(((x - 290) / 36) ** 2 + ((z + 1175) / 54) ** 2))
  const archDip = Math.exp(-(((x - 180) / 26) ** 2 + ((z + 976) / 22) ** 2))

  const sculpted =
    baseShape -
    neGully +
    ridgeDetail * (4.5 + 9.2 * relief) +
    broadVar * (2.5 + 5.8 * relief) +
    microVar * (0.9 + 2.6 * relief)

  const out = Math.max(0, sculpted * (1 - 0.85 * archDip))
  return out * borderMask * sanctuaryMask * H_SCALE
}

export function mandalayHillHeightAt (x, z, refY = 0) {
  const sample = sampleMandalayHillSurface(x, z, refY, rawMandalayHillHeight)
  return sample ? sample.height : null
}

export function mandalayHillNormalAt (x, z, refY = 0) {
  const eps = 1.1
  const hL = mandalayHillHeightAt(x - eps, z, refY) ?? 0
  const hR = mandalayHillHeightAt(x + eps, z, refY) ?? 0
  const hD = mandalayHillHeightAt(x, z - eps, refY) ?? 0
  const hU = mandalayHillHeightAt(x, z + eps, refY) ?? 0
  const nx = hL - hR
  const nz = hD - hU
  const ny = 2 * eps
  const len = Math.hypot(nx, ny, nz) || 1
  return { x: nx / len, y: ny / len, z: nz / len }
}

function createHillDetailTexture () {
  if (typeof document === 'undefined') return null
  const size = 256
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#dcdcdc'
  ctx.fillRect(0, 0, size, size)

  const rng = seededRng(SEED + 313)
  for (let i = 0; i < 3600; i++) {
    const x = rng() * size
    const y = rng() * size
    const s = 1 + rng() * 3.2
    const shade = 185 + Math.floor(rng() * 62)
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`
    ctx.fillRect(x, y, s, s)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(28, 26)
  return tex
}

export function buildMandalayHillTerrainMesh (mobile = false) {
  const width = BOUNDS.maxX - BOUNDS.minX // 356
  const depth = BOUNDS.maxZ - BOUNDS.minZ // 330
  const cx = (BOUNDS.minX + BOUNDS.maxX) * 0.5 // 190
  const cz = (BOUNDS.minZ + BOUNDS.maxZ) * 0.5 // -1131
  const segs = mobile ? MANDALAY_HILL_CONFIG.terrainSegmentsMobile : MANDALAY_HILL_CONFIG.terrainSegmentsDesktop

  const geo = new THREE.PlaneGeometry(width, depth, segs.x, segs.z)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const surfaceKind = new Uint8Array(pos.count)

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i) + cx
    const vz = pos.getZ(i) + cz
    pos.setX(i, vx)
    pos.setZ(i, vz)

    const sample = sampleMandalayHillSurface(vx, vz, null, rawMandalayHillHeight)
    let vy = sample ? sample.height : 0
    if (sample && (sample.surface === 'asphalt' || sample.surface === 'plaza' || sample.surface === 'stairs')) {
      vy -= 0.16
      surfaceKind[i] = 1
    }

    const nearEntrance = Math.abs(vx - 180) <= 9 && vz >= -992
    if (
      !nearEntrance &&
      (vx <= BOUNDS.minX + 3.2 ||
        vx >= BOUNDS.maxX - 3.2 ||
        vz <= BOUNDS.minZ + 3.2 ||
        vz >= BOUNDS.maxZ - 3.2)
    ) {
      vy = Math.min(vy, -0.28)
    }
    pos.setY(i, vy)
  }

  geo.computeVertexNormals()
  const norm = geo.attributes.normal
  const colors = new Float32Array(pos.count * 3)
  const tmpCol = new THREE.Color()

  const colDeepGreen = new THREE.Color(0x3a642e)
  const colLushGreen = new THREE.Color(0x52803c)
  const colDryOlive = new THREE.Color(0x88944a)
  const colWarmSoil = new THREE.Color(0x8b7555)
  const colRockGray = new THREE.Color(0x7c7468)
  const colRockDark = new THREE.Color(0x5e584e)
  const colRockLight = new THREE.Color(0x9f9688)

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i)
    const vy = pos.getY(i)
    const vz = pos.getZ(i)
    const slope = norm.getY(i)
    const micro = fbm2D(vx * 0.048, vz * 0.048, 3, 2.0, 0.5, SEED + 71)

    if (surfaceKind[i] === 1) {
      tmpCol.copy(colRockDark)
    } else {
      const rockBySlope = smoothstep(0.87, 0.65, slope)
      const rockByCliff = smoothstep(30, 56, vy) * (0.35 + 0.35 * Math.max(0, micro))
      const rockMix = Math.min(1, Math.max(rockBySlope, rockByCliff))

      if (vy < 20) {
        tmpCol.copy(colDeepGreen).lerp(colLushGreen, smoothstep(2, 18, vy) * 0.72 + micro * 0.25)
      } else if (vy < 44) {
        tmpCol.copy(colLushGreen).lerp(colDryOlive, smoothstep(20, 42, vy) * 0.72 + micro * 0.28)
        if (slope < 0.89) tmpCol.lerp(colWarmSoil, smoothstep(0.89, 0.76, slope) * 0.55)
      } else {
        tmpCol.copy(colDryOlive).lerp(colWarmSoil, smoothstep(44, 60, vy) * 0.45 + micro * 0.2)
      }

      if (rockMix > 0.04) {
        const rockShade = new THREE.Color()
          .copy(colRockGray)
          .lerp(micro > 0 ? colRockLight : colRockDark, Math.min(1, Math.abs(micro) * 1.45))
        tmpCol.lerp(rockShade, rockMix)
      }
    }

    colors[i * 3] = tmpCol.r
    colors[i * 3 + 1] = tmpCol.g
    colors[i * 3 + 2] = tmpCol.b
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: createHillDetailTexture(),
    roughness: 0.93,
    metalness: 0.02
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'MANDALAY_HILL_TERRAIN'
  mesh.receiveShadow = true
  mesh.castShadow = false
  return mesh
}
