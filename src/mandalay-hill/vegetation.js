import * as THREE from 'three'
import { MANDALAY_HILL_CONFIG } from './config.js'
import { seededRng } from '../shan-yoma/noise.js'
import { HILL_ROAD_SAMPLES, HILL_PLAZAS, HILL_STAIRS, sampleMandalayHillSurface } from './road.js'
import { rawMandalayHillHeight, mandalayHillNormalAt } from './terrain.js'

const BOUNDS = MANDALAY_HILL_CONFIG.bounds
const SEED = MANDALAY_HILL_CONFIG.seed
const EXC = MANDALAY_HILL_CONFIG.exclusions

function pushBatch (parent, geo, mat, entries, cast = false) {
  if (!entries.length) return null
  const mesh = new THREE.InstancedMesh(geo, mat, entries.length)
  mesh.frustumCulled = false
  mesh.castShadow = cast
  mesh.receiveShadow = true
  const m = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const scl = new THREE.Vector3()
  for (let i = 0; i < entries.length; i++) {
    const [x, y, z, sx, sy, sz, rotY = 0, rotX = 0] = entries[i]
    quat.setFromEuler(new THREE.Euler(rotX, rotY, 0))
    pos.set(x, y, z)
    scl.set(sx, sy, sz)
    m.compose(pos, quat, scl)
    mesh.setMatrixAt(i, m)
  }
  mesh.instanceMatrix.needsUpdate = true
  parent.add(mesh)
  return mesh
}

function pointToSegDist (px, pz, a, b) {
  const vx = b.x1 - b.x0
  const vz = b.z1 - b.z0
  const l2 = vx * vx + vz * vz
  const t = Math.max(0, Math.min(1, ((px - a.x0) * vx + (pz - a.z0) * vz) / (l2 || 1)))
  return Math.hypot(px - (a.x0 + vx * t), pz - (a.z0 + vz * t))
}

function isProtectedZone (x, z, pad = 3.5) {
  if (z > -992) return true
  const pp = HILL_PLAZAS.parking
  if (x >= pp.minX - pad - 2 && x <= pp.maxX + pad + 2 && z >= pp.minZ - pad - 2 && z <= pp.maxZ + pad + 2) {
    return true
  }
  const sp = HILL_PLAZAS.summit
  if (x >= sp.minX - pad - 2 && x <= sp.maxX + pad + 2 && z >= sp.minZ - pad - 2 && z <= sp.maxZ + pad + 2) {
    return true
  }
  const bp = HILL_PLAZAS.balcony
  if (Math.hypot(x - bp.x, z - bp.z) <= bp.radius + pad + 1.5) return true

  const tp = HILL_PLAZAS.turnout
  if (Math.hypot(x - tp.x, z - tp.z) <= tp.radius + pad + 1.5) return true

  const gs = HILL_STAIRS.grand
  if (x >= gs.x0 - gs.halfW - pad - 1 && x <= gs.x0 + gs.halfW + pad + 1 && z >= gs.z1 - 4 && z <= gs.z0 + 4) {
    return true
  }

  for (const ld of HILL_STAIRS.westLandings) {
    if (Math.hypot(x - ld.x, z - ld.z) <= ld.r + pad + 1.5) return true
  }
  for (const fl of HILL_STAIRS.westFlights) {
    if (pointToSegDist(x, z, fl, fl) <= fl.halfW + pad + 1.2) return true
  }

  const tk = MANDALAY_HILL_CONFIG.landmarks.telecomPeak
  if (Math.hypot(x - tk.x, z - tk.z) <= 6.5 + pad) return true

  // Keep Royal Teak Monastery & Kuthodaw Pagoda yards clear
  for (const ex of [EXC.monastery, EXC.kuthodaw]) {
    if (
      Math.abs(x - ex.x) <= ex.halfW + pad + 4 &&
      Math.abs(z - ex.z) <= ex.halfD + pad + 4
    ) {
      return true
    }
  }
  return false
}

export function buildMandalayHillVegetation (parent, mobile = false) {
  const root = new THREE.Group()
  root.name = 'MANDALAY_HILL_VEGETATION_AND_ROCKS'
  parent.add(root)

  const densityT = MANDALAY_HILL_CONFIG.treeDensity * (mobile ? 0.58 : 1.0)
  const densityR = MANDALAY_HILL_CONFIG.rockDensity * (mobile ? 0.65 : 1.0)
  const rng = seededRng(SEED + 991)

  const trunks = []
  const emeraldCrowns = []
  const lushCrowns = []
  const oliveCrowns = []
  const flameCrowns = []
  const blossomCrowns = []
  const shrubs = []
  const rocksLight = []
  const rocksMid = []
  const rocksDark = []

  const addTree = (x, y, z, s, bucket, rotY) => {
    trunks.push([x, y + 1.9 * s, z, 0.38 * s, 3.8 * s, 0.38 * s, rotY])
    const cy = y + 4.35 * s
    bucket.push([x, cy, z, 2.0 * s, 1.65 * s, 2.0 * s, rotY])
    bucket.push([
      x + Math.cos(rotY) * 1.0 * s,
      cy - 0.35 * s,
      z + Math.sin(rotY) * 1.0 * s,
      1.35 * s,
      1.15 * s,
      1.35 * s,
      rotY
    ])
    bucket.push([
      x - Math.cos(rotY) * 0.9 * s,
      cy - 0.3 * s,
      z - Math.sin(rotY) * 0.9 * s,
      1.3 * s,
      1.12 * s,
      1.3 * s,
      rotY
    ])
    bucket.push([x, cy + 1.1 * s, z, 1.25 * s, 1.15 * s, 1.25 * s, rotY])
  }

  // 1. Stratified seasonal Myanmar forest along lower, middle & upper slopes
  const treeTries = Math.round(980 * densityT)
  for (let i = 0; i < treeTries; i++) {
    const x = BOUNDS.minX + 8 + rng() * (BOUNDS.maxX - BOUNDS.minX - 16)
    const z = BOUNDS.minZ + 10 + rng() * (BOUNDS.maxZ - BOUNDS.minZ - 26)
    if (isProtectedZone(x, z, 3.6)) continue

    const sample = sampleMandalayHillSurface(x, z, null, rawMandalayHillHeight)
    if (!sample || sample.surface !== 'terrain' || sample.height < 1.8) continue
    const halfW = sample.hit ? sample.hit.halfWidth : 4.5
    if (sample.roadDist < halfW + 3.4) continue

    const norm = mandalayHillNormalAt(x, z, sample.height)
    const rotY = rng() * Math.PI * 2
    const y = sample.height

    // Steep rocky faces get limestone boulders & sparse dry shrubs
    if (norm.y < 0.77) {
      if (rng() < 0.65 * densityR) {
        const rb = rng() < 0.33 ? rocksLight : rng() < 0.66 ? rocksMid : rocksDark
        const sx = 3.0 + rng() * 3.8
        const sy = 2.2 + rng() * 3.0
        const sz = 3.0 + rng() * 3.6
        rb.push([x, y - sy * 0.22, z, sx, sy, sz, rotY, (rng() - 0.5) * 0.35])
      }
      continue
    }

    // Upper crest (>44m): sparser trees + exposed rock; Keep sightlines SW toward Palace relatively open
    if (y > 44 && rng() > 0.42) {
      if (norm.y < 0.89 && rng() < 0.55) {
        rocksMid.push([x, y - 0.5, z, 3.4 + rng() * 3.0, 2.2 + rng() * 2.2, 3.2 + rng() * 2.8, rotY])
      }
      continue
    }

    const s = (y < 24 ? 0.92 + rng() * 0.52 : y < 44 ? 0.8 + rng() * 0.45 : 0.68 + rng() * 0.35)
    const roll = rng()
    const bucket =
      roll < 0.28
        ? emeraldCrowns
        : roll < 0.56
        ? lushCrowns
        : roll < 0.78
        ? oliveCrowns
        : roll < 0.91
        ? flameCrowns
        : blossomCrowns
    addTree(x, y, z, s, bucket, rotY)

    if (rng() < 0.45) {
      shrubs.push([
        x + (rng() - 0.5) * 2.6,
        y + 0.55,
        z + (rng() - 0.5) * 2.6,
        1.1 + rng() * 0.55,
        0.75 + rng() * 0.4,
        1.1 + rng() * 0.55,
        rotY
      ])
    }
  }

  // 2. Exposed granite cliff outcrops flanking road cut-banks & eastern cliff beneath Balcony
  const cliffSamples = Math.round(68 * densityR)
  for (let i = 14; i < HILL_ROAD_SAMPLES.length - 10; i += 4) {
    const sp = HILL_ROAD_SAMPLES[i]
    for (const side of [-1, 1]) {
      const lat = sp.halfWidth + 4.4 + rng() * 4.5
      const ox = sp.x + side * sp.rx * lat
      const oz = sp.z + side * sp.rz * lat
      if (isProtectedZone(ox, oz, 2.2)) continue
      const sample = sampleMandalayHillSurface(ox, oz, sp.y, rawMandalayHillHeight)
      if (!sample || sample.surface !== 'terrain' || sample.roadDist < sp.halfWidth + 3.6) continue
      if (sample.height > sp.y + 0.8 && rng() < 0.72) {
        const rb = (i + side) % 2 === 0 ? rocksMid : rocksDark
        rb.push([ox, sample.height - 0.4, oz, 3.6 + rng() * 3.4, 2.6 + rng() * 2.8, 3.4 + rng() * 3.0, rng() * Math.PI * 2, (rng() - 0.5) * 0.22])
      }
    }
  }

  // Exposed craggy cliff boulders below Eastern Panoramic Balcony overlooking Kuthodaw
  const bp = HILL_PLAZAS.balcony
  for (let k = 0; k < cliffSamples; k++) {
    const a = -Math.PI * 0.48 + rng() * Math.PI * 0.96
    const rad = bp.radius + 2.5 + rng() * 14.0
    const rx = bp.x + Math.cos(a) * rad
    const rz = bp.z + Math.sin(a) * rad
    if (isProtectedZone(rx, rz, 1.8)) continue
    const ry = rawMandalayHillHeight(rx, rz)
    if (ry < 6) continue
    const bucket = k % 3 === 0 ? rocksLight : k % 3 === 1 ? rocksMid : rocksDark
    bucket.push([rx, ry - 0.8, rz, 4.4 + rng() * 4.6, 3.2 + rng() * 4.0, 4.2 + rng() * 4.0, rng() * Math.PI * 2])
  }

  const trunkGeo = new THREE.CylinderGeometry(0.42, 0.62, 1, 7)
  const crownGeo = new THREE.IcosahedronGeometry(1, 1)
  const rockGeo = new THREE.IcosahedronGeometry(0.5, 1)

  pushBatch(root, trunkGeo, new THREE.MeshStandardMaterial({ color: 0x674b36, roughness: 0.92 }), trunks)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0x2c5e2c, roughness: 0.88 }), emeraldCrowns, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0x488238, roughness: 0.86 }), lushCrowns, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0x76993d, roughness: 0.84 }), oliveCrowns, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0xd9481e, roughness: 0.78 }), flameCrowns, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0xde6494, roughness: 0.78 }), blossomCrowns, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0x4f7d38, roughness: 0.88 }), shrubs, false)

  pushBatch(root, rockGeo, new THREE.MeshStandardMaterial({ color: 0x999082, roughness: 0.94 }), rocksLight, true)
  pushBatch(root, rockGeo, new THREE.MeshStandardMaterial({ color: 0x7d766b, roughness: 0.95 }), rocksMid, true)
  pushBatch(root, rockGeo, new THREE.MeshStandardMaterial({ color: 0x625c53, roughness: 0.96 }), rocksDark, true)

  return root
}
