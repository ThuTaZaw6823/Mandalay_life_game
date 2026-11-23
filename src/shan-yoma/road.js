import * as THREE from 'three'
import { SHAN_YOMA_CONFIG } from './config.js'
import { smoothstep } from './noise.js'

const ROAD_HALF = SHAN_YOMA_CONFIG.roadHalfWidth
const DIRT_HALF = SHAN_YOMA_CONFIG.dirtRoadHalfWidth
const MAX_GRADE = SHAN_YOMA_CONFIG.maxRoadGrade
const CELL_SIZE = 24

function buildControlCurve (ctrlPts, sampleCount) {
  const vecs = ctrlPts.map(p => new THREE.Vector3(p[0], p[1], p[2]))
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5)
  return curve.getSpacedPoints(sampleCount).map(v => ({ x: v.x, y: v.y, z: v.z }))
}

function finalizeSplineSamples (rawSamples, { lockStartY, lockEndY, maxGrade, plateaus = [] }) {
  const n = rawSamples.length
  const yArr = rawSamples.map(p => p.y)
  const dsArr = new Array(n).fill(0)
  for (let i = 1; i < n; i++) {
    dsArr[i] = Math.hypot(rawSamples[i].x - rawSamples[i - 1].x, rawSamples[i].z - rawSamples[i - 1].z)
  }

  // Smooth interior elevations (weighted passes) while keeping locked ends & plateaus
  for (let pass = 0; pass < 4; pass++) {
    const nextY = [...yArr]
    for (let i = 1; i < n - 1; i++) {
      nextY[i] = yArr[i - 1] * 0.25 + yArr[i] * 0.5 + yArr[i + 1] * 0.25
    }
    for (let i = 0; i < n; i++) {
      const p = rawSamples[i]
      for (const pl of plateaus) {
        const w = pl.weight(p, i, n)
        if (w > 0) nextY[i] = nextY[i] + (pl.y - nextY[i]) * w
      }
      yArr[i] = nextY[i]
    }
    if (lockStartY != null) yArr[0] = lockStartY
    if (lockEndY != null) yArr[n - 1] = lockEndY
  }

  if (lockStartY != null) yArr[0] = lockStartY
  if (lockEndY != null) yArr[n - 1] = lockEndY

  // Enforce monotonic non-decreasing + strictly bounded grade forward and backward
  for (let i = 1; i < n; i++) {
    const maxStep = dsArr[i] * maxGrade
    yArr[i] = Math.max(yArr[i - 1], Math.min(yArr[i], yArr[i - 1] + maxStep))
  }
  if (lockEndY != null) yArr[n - 1] = lockEndY
  for (let i = n - 2; i >= 0; i--) {
    const maxStep = dsArr[i + 1] * maxGrade
    yArr[i] = Math.min(yArr[i + 1], Math.max(yArr[i], yArr[i + 1] - maxStep))
  }
  if (lockStartY != null) {
    for (let i = 0; i < n && rawSamples[i].x <= 936; i++) yArr[i] = lockStartY
  }

  let sTotal = 0
  const out = rawSamples.map((p, i) => {
    sTotal += dsArr[i]
    const prev = rawSamples[Math.max(0, i - 1)]
    const next = rawSamples[Math.min(n - 1, i + 1)]
    let tx = next.x - prev.x
    let tz = next.z - prev.z
    const tl = Math.hypot(tx, tz) || 1
    tx /= tl
    tz /= tl
    const dsPrev = dsArr[i] || 1
    const grade = i > 0 ? (yArr[i] - yArr[i - 1]) / dsPrev : 0
    return {
      x: p.x,
      y: Number(yArr[i].toFixed(4)),
      z: p.z,
      s: sTotal,
      tx,
      tz,
      rx: -tz,
      rz: tx,
      grade
    }
  })
  return out
}

const MAIN_CTRL = [
  [906, 0.0, 288],
  [936, 0.0, 288],
  [975, 2.2, 272],
  [1022, 7.0, 232],
  [1030, 12.0, 168],
  [1076, 18.0, 124],
  [1148, 25.0, 96],
  [1186, 31.0, 42],
  [1116, 36.5, -2],
  [1052, 41.5, -38],
  [1118, 47.0, -96],
  [1184, 52.0, -158],
  [1172, 54.0, -214],
  [1172, 54.0, -236],
  [1192, 58.0, -296],
  [1142, 64.5, -365],
  [1106, 71.0, -430],
  [1152, 78.5, -485],
  [1208, 85.0, -545],
  [1134, 92.0, -612],
  [1120, 98.5, -678],
  [1198, 105.5, -736],
  [1202, 110.0, -786],
  [1196, 110.0, -805]
]

export const MAIN_ROAD_SAMPLES = finalizeSplineSamples(
  buildControlCurve(MAIN_CTRL, SHAN_YOMA_CONFIG.roadCurveSamples),
  {
    lockStartY: 0.0,
    lockEndY: 110.0,
    maxGrade: MAX_GRADE,
    plateaus: [
      {
        y: 0.0,
        weight: p => (p.x <= 936 ? 1.0 : 0)
      },
      {
        y: 54.0,
        weight: p =>
          Math.abs(p.x - 1173) < 12 && p.z >= -238 && p.z <= -212 ? 0.92 : 0
      },
      {
        y: 110.0,
        weight: p => (p.z <= -788 ? 0.96 : 0)
      }
    ]
  }
)

function findClosestSample (samples, tx, tz) {
  let best = samples[0]
  let bestD = Infinity
  for (const s of samples) {
    const d = Math.hypot(s.x - tx, s.z - tz)
    if (d < bestD) {
      bestD = d
      best = s
    }
  }
  return best
}

export const TEA_SHOP_ANCHOR = findClosestSample(
  MAIN_ROAD_SAMPLES,
  SHAN_YOMA_CONFIG.landmarks.teaShop.x,
  SHAN_YOMA_CONFIG.landmarks.teaShop.z
)

export const SUMMIT_ANCHOR = MAIN_ROAD_SAMPLES[MAIN_ROAD_SAMPLES.length - 1]
export const DIRT_START_ANCHOR = findClosestSample(MAIN_ROAD_SAMPLES, 1030, 168)
export const DIRT_END_ANCHOR = findClosestSample(MAIN_ROAD_SAMPLES, 1085, -67)

const DIRT_CTRL = [
  [DIRT_START_ANCHOR.x, DIRT_START_ANCHOR.y, DIRT_START_ANCHOR.z],
  [1002, 13.0, 112],
  [996, 14.0, 46],
  [980, 21.0, -45],
  [992, 27.5, -110],
  [1048, 36.0, -110],
  [DIRT_END_ANCHOR.x, DIRT_END_ANCHOR.y, DIRT_END_ANCHOR.z]
]

export const DIRT_ROAD_SAMPLES = (() => {
  const raw = buildControlCurve(DIRT_CTRL, SHAN_YOMA_CONFIG.dirtRoadSamples)
  return finalizeSplineSamples(raw, {
    lockStartY: DIRT_START_ANCHOR.y,
    lockEndY: DIRT_END_ANCHOR.y,
    maxGrade: 0.145,
    plateaus: [
      {
        y: 14.0,
        weight: p => (Math.hypot(p.x - 996, p.z - 46) < 18 ? 0.9 : 0)
      }
    ]
  })
})()

export const SHAN_PLAZAS = Object.freeze({
  entrance: Object.freeze({
    x: 922,
    z: 288,
    minX: 904,
    maxX: 942,
    minZ: 281.5,
    maxZ: 294.5,
    y: 0.0
  }),
  teaShop: Object.freeze({
    x: TEA_SHOP_ANCHOR.x,
    z: TEA_SHOP_ANCHOR.z,
    minX: TEA_SHOP_ANCHOR.x - 1.5,
    maxX: TEA_SHOP_ANCHOR.x + 17.5,
    minZ: TEA_SHOP_ANCHOR.z - 16,
    maxZ: TEA_SHOP_ANCHOR.z + 16,
    y: TEA_SHOP_ANCHOR.y
  }),
  summit: Object.freeze({
    x: SUMMIT_ANCHOR.x,
    z: SUMMIT_ANCHOR.z,
    minX: SUMMIT_ANCHOR.x - 22,
    maxX: SUMMIT_ANCHOR.x + 22,
    minZ: SUMMIT_ANCHOR.z - 18,
    maxZ: SUMMIT_ANCHOR.z + 14,
    deckMinX: SUMMIT_ANCHOR.x - 45,
    deckMaxX: SUMMIT_ANCHOR.x - 18,
    deckMinZ: SUMMIT_ANCHOR.z - 13,
    deckMaxZ: SUMMIT_ANCHOR.z + 9,
    y: SUMMIT_ANCHOR.y
  }),
  village: Object.freeze({
    x: SHAN_YOMA_CONFIG.landmarks.village.x,
    z: SHAN_YOMA_CONFIG.landmarks.village.z,
    radius: 25,
    blendRadius: 48,
    y: SHAN_YOMA_CONFIG.landmarks.village.y
  })
})

function buildSpatialGrid (samples, pad = 24) {
  const grid = new Map()
  const key = (cx, cz) => `${cx},${cz}`
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    const minCx = Math.floor((Math.min(a.x, b.x) - pad) / CELL_SIZE)
    const maxCx = Math.floor((Math.max(a.x, b.x) + pad) / CELL_SIZE)
    const minCz = Math.floor((Math.min(a.z, b.z) - pad) / CELL_SIZE)
    const maxCz = Math.floor((Math.max(a.z, b.z) + pad) / CELL_SIZE)
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const k = key(cx, cz)
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(i)
      }
    }
  }
  return grid
}

const MAIN_GRID = buildSpatialGrid(MAIN_ROAD_SAMPLES, 24)
const DIRT_GRID = buildSpatialGrid(DIRT_ROAD_SAMPLES, 18)

function queryClosestRoad (samples, grid, x, z, refY = null, maxDist = 26) {
  const cx = Math.floor(x / CELL_SIZE)
  const cz = Math.floor(z / CELL_SIZE)
  const indices = grid.get(`${cx},${cz}`)
  if (!indices || !indices.length) return null

  let best = null
  let bestScore = Infinity
  for (const idx of indices) {
    const a = samples[idx]
    const b = samples[idx + 1]
    const vx = b.x - a.x
    const vz = b.z - a.z
    const l2 = vx * vx + vz * vz
    if (l2 < 1e-6) continue
    const u = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / l2))
    const px = a.x + vx * u
    const pz = a.z + vz * u
    const py = a.y + (b.y - a.y) * u
    const dx = x - px
    const dz = z - pz
    const dist = Math.hypot(dx, dz)
    if (dist > maxDist) continue

    const rx = a.rx + (b.rx - a.rx) * u
    const rz = a.rz + (b.rz - a.rz) * u
    const signedLat = dx * rx + dz * rz
    const yPenalty = refY != null && refY > 0.5 ? Math.abs(py - refY) * 0.45 : 0
    const score = dist + yPenalty
    if (score < bestScore) {
      bestScore = score
      best = {
        idx,
        u,
        x: px,
        y: py,
        z: pz,
        dist,
        signedLat,
        tx: a.tx + (b.tx - a.tx) * u,
        tz: a.tz + (b.tz - a.tz) * u,
        rx,
        rz
      }
    }
  }
  return best
}

export function isMainRoadSideGuarded (i, sideSign) {
  const p = MAIN_ROAD_SAMPLES[i]
  if (!p) return false
  if (p.x <= 956 || p.y < 5.5) return false
  if (p.z <= -790) return false
  if (sideSign === 1 && Math.hypot(p.x - TEA_SHOP_ANCHOR.x, p.z - TEA_SHOP_ANCHOR.z) < 19) {
    return false
  }
  if (
    sideSign === -1 &&
    (Math.hypot(p.x - DIRT_START_ANCHOR.x, p.z - DIRT_START_ANCHOR.z) < 10.5 ||
      Math.hypot(p.x - DIRT_END_ANCHOR.x, p.z - DIRT_END_ANCHOR.z) < 10.5)
  ) {
    return false
  }
  return true
}

export function isMainRoadGuardrailSegment (i) {
  return isMainRoadSideGuarded(i, -1) || isMainRoadSideGuarded(i, 1)
}

export function queryMainRoad (x, z, refY = null, maxDist = 26) {
  return queryClosestRoad(MAIN_ROAD_SAMPLES, MAIN_GRID, x, z, refY, maxDist)
}

export function queryDirtRoad (x, z, refY = null, maxDist = 18) {
  return queryClosestRoad(DIRT_ROAD_SAMPLES, DIRT_GRID, x, z, refY, maxDist)
}

/**
 * Unified Shan Yoma surface height + surface type + road proximity query.
 * Shared identically by vehicles, character feet, vegetation exclusion, and terrain carving.
 */
export function sampleShanYomaSurface (x, z, refY = null, rawTerrainFn = null) {
  const b = SHAN_YOMA_CONFIG.bounds
  const inEntranceZone = x >= SHAN_PLAZAS.entrance.minX && x <= SHAN_PLAZAS.entrance.maxX &&
    z >= SHAN_PLAZAS.entrance.minZ - 4 && z <= SHAN_PLAZAS.entrance.maxZ + 4
  if (!inEntranceZone && (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ)) {
    return null
  }

  // 1. Flat entrance tie-in apron (connects seamlessly to city avenue z=288, x=906..936)
  const ep = SHAN_PLAZAS.entrance
  if (x >= ep.minX && x <= ep.maxX && z >= ep.minZ && z <= ep.maxZ) {
    return { height: ep.y, surface: 'asphalt', roadDist: 0, dirtDist: 99, hit: null }
  }

  // 2. Summit Viewpoint Plaza & Cantilevered Viewing Deck
  const sp = SHAN_PLAZAS.summit
  const onSummitDeck = x >= sp.deckMinX && x <= sp.deckMaxX && z >= sp.deckMinZ && z <= sp.deckMaxZ
  const onSummitCourt = x >= sp.minX && x <= sp.maxX && z >= sp.minZ && z <= sp.maxZ
  if ((onSummitDeck || onSummitCourt) && (refY == null || refY >= sp.y - 12)) {
    return { height: sp.y, surface: 'plaza', roadDist: 0, dirtDist: 99, hit: null }
  }

  // 3. Tea Shop Pull-Off Parking Terrace
  const tp = SHAN_PLAZAS.teaShop
  if (x >= tp.minX && x <= tp.maxX && z >= tp.minZ && z <= tp.maxZ && (refY == null || refY >= tp.y - 12)) {
    return { height: tp.y, surface: 'plaza', roadDist: 0, dirtDist: 99, hit: null }
  }

  const mainHit = queryMainRoad(x, z, refY, 24)
  const dirtHit = queryDirtRoad(x, z, refY, 16)
  const roadDist = mainHit ? mainHit.dist : 99
  const dirtDist = dirtHit ? dirtHit.dist : 99

  // 4. Main Asphalt Highway carriageway
  if (mainHit && mainHit.dist <= ROAD_HALF + 0.55) {
    return {
      height: mainHit.y,
      surface: 'asphalt',
      roadDist: mainHit.dist,
      dirtDist,
      hit: mainHit
    }
  }

  // 5. Village Dirt Trail
  if (dirtHit && dirtHit.dist <= DIRT_HALF + 0.45) {
    return {
      height: dirtHit.y,
      surface: 'dirt',
      roadDist,
      dirtDist: dirtHit.dist,
      hit: dirtHit
    }
  }

  // 6. Blended mountain terrain + roadside embankment shaping
  let baseH = rawTerrainFn ? rawTerrainFn(x, z) : 0

  // Smoothly flatten Shan Valley Village yard
  const vp = SHAN_PLAZAS.village
  const vDist = Math.hypot(x - vp.x, z - vp.z)
  if (vDist < vp.blendRadius) {
    const w = 1 - smoothstep(vp.radius, vp.blendRadius, vDist)
    baseH = baseH + (vp.y - baseH) * w
  }

  // Blend Tea Shop eastern hill shoulder smoothly outside the terrace edge
  if (x >= tp.minX - 10 && x <= tp.maxX + 12 && z >= tp.minZ - 12 && z <= tp.maxZ + 12) {
    const dx = Math.max(0, x < tp.minX ? tp.minX - x : x > tp.maxX ? x - tp.maxX : 0)
    const dz = Math.max(0, z < tp.minZ ? tp.minZ - z : z > tp.maxZ ? z - tp.maxZ : 0)
    const td = Math.hypot(dx, dz)
    if (td > 0 && td < 12) {
      const w = 1 - smoothstep(0, 12, td)
      baseH = baseH + (tp.y - baseH) * w
    }
  }

  // Blend Summit Plaza slopes cleanly outside perimeter
  if (x >= sp.minX - 16 && x <= sp.maxX + 16 && z >= sp.minZ - 16 && z <= sp.maxZ + 16) {
    const dx = Math.max(0, x < sp.minX ? sp.minX - x : x > sp.maxX ? x - sp.maxX : 0)
    const dz = Math.max(0, z < sp.minZ ? sp.minZ - z : z > sp.maxZ ? z - sp.maxZ : 0)
    const sd = Math.hypot(dx, dz)
    if (sd > 0 && sd < 16) {
      const w = 1 - smoothstep(0, 16, sd)
      baseH = baseH + (sp.y - 0.8 - baseH) * w
    }
  }

  // Corridor blend around asphalt highway & dirt spur so roads never bury or float
  if (mainHit && mainHit.dist < ROAD_HALF + 16) {
    const edgeD = Math.max(0, mainHit.dist - ROAD_HALF)
    const w = 1 - smoothstep(0.4, 16.0, edgeD)
    baseH = baseH + (mainHit.y - 0.12 - baseH) * w
  }
  if (dirtHit && dirtHit.dist < DIRT_HALF + 10) {
    const edgeD = Math.max(0, dirtHit.dist - DIRT_HALF)
    const w = 1 - smoothstep(0.3, 10.0, edgeD)
    baseH = baseH + (dirtHit.y - 0.08 - baseH) * w
  }

  return {
    height: Math.max(0, baseH),
    surface: 'terrain',
    roadDist,
    dirtDist,
    hit: mainHit || dirtHit
  }
}

/**
 * Prevents cars from driving off exposed cliff guardrails or off the elevated Summit Deck
 * while keeping smooth sliding along curves and unobstructed openings at entrance & plazas.
 */
export function enforceShanYomaGuardrails (x, z, prevX, prevZ, radius = 1.6, refY = null) {
  const b = SHAN_YOMA_CONFIG.bounds
  if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) {
    return { x, z, blocked: false }
  }

  // Summit cantilevered deck & plaza western/northern drop-off guardrails
  const sp = SHAN_PLAZAS.summit
  if (refY != null && refY >= sp.y - 8 && z <= sp.maxZ + 2 && z >= sp.minZ - 6 && x <= sp.maxX + 4) {
    const minDeckX = z <= sp.deckMaxZ && z >= sp.deckMinZ ? sp.deckMinX + 1.4 : sp.minX + 1.2
    const minSummitZ = sp.minZ + 1.4
    let cx = x
    let cz = z
    let hitDeck = false
    if (prevX >= minDeckX - 0.5 && cx < minDeckX) {
      cx = minDeckX
      hitDeck = true
    }
    if (prevZ >= minSummitZ - 0.5 && cz < minSummitZ) {
      cz = minSummitZ
      hitDeck = true
    }
    if (hitDeck) return { x: cx, z: cz, blocked: true }
  }

  const prevHit = queryMainRoad(prevX, prevZ, refY, ROAD_HALF + 2.5)
  const hit = queryMainRoad(x, z, refY, ROAD_HALF + 4.5)
  if (!prevHit || !hit) return { x, z, blocked: false }
  if (!isMainRoadGuardrailSegment(hit.idx)) return { x, z, blocked: false }

  const railLimit = ROAD_HALF + 0.15 - Math.min(1.0, radius * 0.35)
  const prevWasInside = Math.abs(prevHit.signedLat) <= ROAD_HALF + 1.2
  if (prevWasInside && Math.abs(hit.signedLat) > railLimit) {
    const sign = Math.sign(hit.signedLat) || 1
    if (!isMainRoadSideGuarded(hit.idx, sign)) {
      return { x, z, blocked: false }
    }
    const nx = hit.x + hit.rx * sign * railLimit
    const nz = hit.z + hit.rz * sign * railLimit
    return { x: nx, z: nz, blocked: true }
  }
  return { x, z, blocked: false }
}
