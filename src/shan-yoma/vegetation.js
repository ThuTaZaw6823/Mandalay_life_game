import * as THREE from 'three'
import { SHAN_YOMA_CONFIG } from './config.js'
import { seededRng } from './noise.js'
import {
  MAIN_ROAD_SAMPLES,
  SHAN_PLAZAS,
  TEA_SHOP_ANCHOR,
  sampleShanYomaSurface
} from './road.js'
import { rawShanYomaHeight, shanYomaNormalAt } from './terrain.js'

const BOUNDS = SHAN_YOMA_CONFIG.bounds
const SEED = SHAN_YOMA_CONFIG.seed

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
  const yAxis = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < entries.length; i++) {
    const [x, y, z, sx, sy, sz, rotY = 0, rotX = 0] = entries[i]
    quat.setFromEuler(new THREE.Euler(rotX, rotY, 0))
    pos.set(x, y, z)
    scl.set(sx, sy, sz)
    m.compose(pos, quat, scl)
    mesh.setMatrixAt(i, m)
    if (rotX === 0 && rotY !== 0) {
      quat.setFromAxisAngle(yAxis, rotY)
    }
  }
  mesh.instanceMatrix.needsUpdate = true
  parent.add(mesh)
  return mesh
}

function isProtectedLandmarkZone (x, z) {
  const tp = SHAN_PLAZAS.teaShop
  if (x >= tp.minX - 5 && x <= tp.maxX + 6 && z >= tp.minZ - 5 && z <= tp.maxZ + 5) {
    return true
  }
  const sp = SHAN_PLAZAS.summit
  if (x >= sp.deckMinX - 5 && x <= sp.maxX + 5 && z >= sp.minZ - 5 && z <= sp.maxZ + 5) {
    return true
  }
  const vp = SHAN_PLAZAS.village
  if (Math.hypot(x - vp.x, z - vp.z) < 35) return true
  if (z >= 274 && z <= 302 && x <= 965) return true
  return false
}

export function buildShanYomaVegetation (parent, mobile = false) {
  const root = new THREE.Group()
  root.name = 'SHAN_YOMA_VEGETATION_AND_ROCKS'
  parent.add(root)

  const density = SHAN_YOMA_CONFIG.vegetationDensity * (mobile ? 0.55 : 1.0)
  const rng = seededRng(SEED + 909)

  const trunks = []
  const pineTrunks = []
  const pinesDark = []
  const foliageDeep = []
  const foliageLush = []
  const foliageOlive = []
  const foliageBlossom = []
  const shrubMatEntries = []
  const rocksLight = []
  const rocksMid = []
  const rocksDark = []

  const addBroadTree = (x, y, z, s, bucket, angle) => {
    trunks.push([x, y + 1.9 * s, z, 0.36 * s, 3.8 * s, 0.36 * s, angle])
    const cy = y + 4.35 * s
    bucket.push([x, cy, z, 1.85 * s, 1.6 * s, 1.85 * s, angle])
    bucket.push([x + Math.cos(angle) * 0.95 * s, cy - 0.4 * s, z + Math.sin(angle) * 0.95 * s, 1.32 * s, 1.15 * s, 1.32 * s, angle])
    bucket.push([x - Math.cos(angle) * 0.9 * s, cy - 0.35 * s, z - Math.sin(angle) * 0.9 * s, 1.28 * s, 1.12 * s, 1.28 * s, angle])
    bucket.push([x, cy + 1.05 * s, z, 1.22 * s, 1.15 * s, 1.22 * s, angle])
  }

  const addHillPine = (x, y, z, s, angle) => {
    pineTrunks.push([x, y + 1.7 * s, z, 0.3 * s, 3.4 * s, 0.3 * s, angle])
    pinesDark.push([x, y + 3.4 * s, z, 3.1 * s, 3.2 * s, 3.1 * s, angle])
    pinesDark.push([x, y + 5.1 * s, z, 2.3 * s, 2.8 * s, 2.3 * s, angle])
    pinesDark.push([x, y + 6.4 * s, z, 1.45 * s, 2.2 * s, 1.45 * s, angle])
  }

  // 1. Stratified forest trees & bushes across the mountain bounds
  const stepCount = Math.round(1450 * density)
  for (let i = 0; i < stepCount; i++) {
    const x = BOUNDS.minX + 12 + rng() * (BOUNDS.maxX - BOUNDS.minX - 20)
    const z = BOUNDS.minZ + 22 + rng() * (BOUNDS.maxZ - BOUNDS.minZ - 48)
    if (isProtectedLandmarkZone(x, z)) continue

    const sample = sampleShanYomaSurface(x, z, null, rawShanYomaHeight)
    if (!sample || sample.height < 1.8) continue
    if (sample.surface !== 'terrain' || sample.roadDist < 8.0 || sample.dirtDist < 5.0) continue

    const norm = shanYomaNormalAt(x, z, sample.height)
    const y = sample.height
    const angle = rng() * Math.PI * 2

    // Craggy boulders & cliffs on steeper slopes or upper elevations
    if (norm.y < 0.85 || y > 68) {
      if (rng() < (norm.y < 0.8 ? 0.55 : 0.35)) {
        const rx = 2.6 + rng() * 4.8
        const ry = 1.8 + rng() * 3.6
        const rz = 2.5 + rng() * 4.4
        const rBucket = i % 3 === 0 ? rocksLight : i % 3 === 1 ? rocksMid : rocksDark
        rBucket.push([x, y - ry * 0.25, z, rx, ry, rz, angle, (rng() - 0.5) * 0.28])
        if (norm.y < 0.72) continue
      }
    }

    if (norm.y < 0.72) continue

    // Elevation-based forest density gradient: dense lower -> medium middle -> sparse summit
    const keepProb = y < 45 ? 0.72 : y < 85 ? 0.44 : 0.14
    if (rng() > keepProb) continue

    const s = y < 45 ? 0.85 + rng() * 0.65 : y < 85 ? 0.75 + rng() * 0.55 : 0.6 + rng() * 0.4
    const pick = rng()
    if (y > 38 && pick < 0.22) {
      addHillPine(x, y, z, s, angle)
    } else if (y < 58 && pick > 0.945) {
      addBroadTree(x, y, z, s * 0.92, foliageBlossom, angle)
    } else {
      const b = pick < 0.42 ? foliageDeep : pick < 0.76 ? foliageLush : foliageOlive
      addBroadTree(x, y, z, s, b, angle)
    }

    // Small roadside shrub clusters near road corridors (safely off asphalt/dirt)
    if (sample.roadDist >= 8.2 && sample.roadDist <= 14.5 && rng() < 0.5) {
      shrubMatEntries.push([
        x + (rng() - 0.5) * 1.4,
        y + 0.45,
        z + (rng() - 0.5) * 1.4,
        0.95 + rng() * 0.5,
        0.72 + rng() * 0.35,
        0.95 + rng() * 0.5,
        angle
      ])
    }
  }

  // 2. Roadside rocky outcrops & lush trees flanking road shoulders for dramatic cliffside drive
  for (let i = 16; i < MAIN_ROAD_SAMPLES.length - 8; i += 6) {
    const sp = MAIN_ROAD_SAMPLES[i]
    for (const side of [-1, 1]) {
      const lat = 8.8 + rng() * 6.5
      const ox = sp.x + side * sp.rx * lat
      const oz = sp.z + side * sp.rz * lat
      if (ox < BOUNDS.minX + 6 || ox > BOUNDS.maxX - 4 || isProtectedLandmarkZone(ox, oz)) continue
      const sample = sampleShanYomaSurface(ox, oz, sp.y, rawShanYomaHeight)
      if (!sample || sample.surface !== 'terrain' || sample.roadDist < 8.0 || sample.dirtDist < 4.8) continue

      const angle = rng() * Math.PI * 2
      if (sample.height > sp.y + 0.8 && rng() < 0.75) {
        // Uphill cut-rock face & boulders
        const rBucket = (i + side) % 2 === 0 ? rocksMid : rocksDark
        rBucket.push([ox, sample.height - 0.4, oz, 3.8 + rng() * 3.8, 2.8 + rng() * 3.2, 3.6 + rng() * 3.4, angle, (rng() - 0.5) * 0.25])
      } else if (rng() < 0.65 && sample.height >= 2.0) {
        shrubMatEntries.push([ox, sample.height + 0.55, oz, 1.15, 0.85, 1.15, angle])
      }
    }
  }

  // 3. Dramatic craggy granite summit peaks rising immediately behind Summit Viewpoint
  const pk = SHAN_YOMA_CONFIG.landmarks.summitPeak
  for (let k = 0; k < 24; k++) {
    const rx = pk.x - 16 + (rng() - 0.5) * 46
    const rz = pk.z + 18 + (rng() - 0.5) * 52
    const ry = rawShanYomaHeight(rx, rz)
    const sx = 5.5 + rng() * 7.5
    const sy = 4.5 + rng() * 8.5
    const sz = 5.5 + rng() * 7.0
    const bucket = k % 3 === 0 ? rocksLight : k % 3 === 1 ? rocksMid : rocksDark
    bucket.push([rx, ry - sy * 0.15, rz, sx, sy, sz, rng() * Math.PI * 2, (rng() - 0.5) * 0.32])
  }

  const trunkGeo = new THREE.CylinderGeometry(0.42, 0.62, 1, 7)
  const crownGeo = new THREE.IcosahedronGeometry(1, 1)
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 7)
  const rockGeo = new THREE.IcosahedronGeometry(0.5, 1)

  pushBatch(root, trunkGeo, new THREE.MeshStandardMaterial({ color: 0x674b36, roughness: 0.92 }), trunks)
  pushBatch(root, trunkGeo, new THREE.MeshStandardMaterial({ color: 0x5c422e, roughness: 0.92 }), pineTrunks)
  pushBatch(root, coneGeo, new THREE.MeshStandardMaterial({ color: 0x2a562d, roughness: 0.88 }), pinesDark, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0x2d5e2e, roughness: 0.88 }), foliageDeep, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0x427a36, roughness: 0.86 }), foliageLush, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0x638f3c, roughness: 0.84 }), foliageOlive, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0xd4608b, roughness: 0.78 }), foliageBlossom, true)
  pushBatch(root, crownGeo, new THREE.MeshStandardMaterial({ color: 0x4b7c38, roughness: 0.88 }), shrubMatEntries, false)

  pushBatch(root, rockGeo, new THREE.MeshStandardMaterial({ color: 0x948d80, roughness: 0.94 }), rocksLight, true)
  pushBatch(root, rockGeo, new THREE.MeshStandardMaterial({ color: 0x7a736a, roughness: 0.95 }), rocksMid, true)
  pushBatch(root, rockGeo, new THREE.MeshStandardMaterial({ color: 0x625c54, roughness: 0.96 }), rocksDark, true)

  return root
}
