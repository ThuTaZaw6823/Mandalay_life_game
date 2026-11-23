import * as THREE from 'three'
import { MANDALAY_HILL_CONFIG } from './config.js'
import { smoothstep } from '../shan-yoma/noise.js'

const BASE_HALF = MANDALAY_HILL_CONFIG.roadHalfWidth
const EXTRA_HALF = MANDALAY_HILL_CONFIG.hairpinExtraHalfWidth
const MAX_GRADE = MANDALAY_HILL_CONFIG.maxRoadGrade
const CELL_SIZE = 20

const MAIN_CTRL = [
  [180, 0.0, -966],
  [180, 0.0, -988],
  [216, 4.2, -1004],
  [242, 8.6, -1026],
  [232, 12.6, -1050],
  [174, 17.0, -1056],
  [114, 21.4, -1064],
  [90, 24.5, -1078],
  [102, 25.4, -1094],
  [156, 29.4, -1104],
  [222, 33.4, -1110],
  [242, 36.6, -1126],
  [186, 40.4, -1136],
  [114, 43.2, -1146],
  [104, 44.6, -1160],
  [138, 45.8, -1164],
  [174, 46.0, -1162]
]

function buildHillRoadSamples () {
  const vecs = MAIN_CTRL.map(p => new THREE.Vector3(p[0], p[1], p[2]))
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5)
  const raw = curve.getSpacedPoints(MANDALAY_HILL_CONFIG.roadCurveSamples).map(v => ({
    x: v.x,
    y: v.y,
    z: v.z
  }))

  const n = raw.length
  const yArr = raw.map(p => p.y)
  const dsArr = new Array(n).fill(0)
  for (let i = 1; i < n; i++) {
    dsArr[i] = Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z)
  }

  for (let pass = 0; pass < 4; pass++) {
    const nextY = [...yArr]
    for (let i = 1; i < n - 1; i++) {
      nextY[i] = yArr[i - 1] * 0.25 + yArr[i] * 0.5 + yArr[i + 1] * 0.25
    }
    for (let i = 0; i < n; i++) {
      const p = raw[i]
      if (p.z >= -988) nextY[i] = 0.0
      else if (p.x >= 165 && p.z <= -1154) nextY[i] = nextY[i] + (46.0 - nextY[i]) * 0.94
      else if (p.x <= 95 && p.z >= -1085 && p.z <= -1068) {
        nextY[i] = nextY[i] + (24.5 - nextY[i]) * 0.85
      }
      yArr[i] = nextY[i]
    }
  }

  yArr[0] = 0.0
  yArr[n - 1] = 46.0

  // Enforce non-decreasing elevation + bounded maximum road gradient forward & backward
  for (let i = 1; i < n; i++) {
    const maxStep = dsArr[i] * MAX_GRADE
    yArr[i] = Math.max(yArr[i - 1], Math.min(yArr[i], yArr[i - 1] + maxStep))
  }
  yArr[n - 1] = 46.0
  for (let i = n - 2; i >= 0; i--) {
    const maxStep = dsArr[i + 1] * MAX_GRADE
    yArr[i] = Math.min(yArr[i + 1], Math.max(yArr[i], yArr[i + 1] - maxStep))
  }
  for (let i = 0; i < n && raw[i].z >= -988; i++) yArr[i] = 0.0
  for (let i = n - 1; i >= 0 && raw[i].x >= 166 && raw[i].z <= -1154; i--) {
    yArr[i] = 46.0
  }

  // First pass tangents
  const tangents = raw.map((p, i) => {
    const prev = raw[Math.max(0, i - 1)]
    const next = raw[Math.min(n - 1, i + 1)]
    let tx = next.x - prev.x
    let tz = next.z - prev.z
    const tl = Math.hypot(tx, tz) || 1
    tx /= tl
    tz /= tl
    return { tx, tz }
  })

  // Compute curvature-based road widening around broad hairpin turns
  let sTotal = 0
  return raw.map((p, i) => {
    sTotal += dsArr[i]
    const prevT = tangents[Math.max(0, i - 4)]
    const nextT = tangents[Math.min(n - 1, i + 4)]
    const cross = Math.abs(prevT.tx * nextT.tz - prevT.tz * nextT.tx)
    const { tx, tz } = tangents[i]
    const bendBoost = i > 10 && i < n - 6 ? Math.min(1, cross * 2.2) * EXTRA_HALF : 0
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
      halfWidth: Number((BASE_HALF + bendBoost).toFixed(3)),
      grade
    }
  })
}

export const HILL_ROAD_SAMPLES = buildHillRoadSamples()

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

export const TURNOUT_ANCHOR = findClosestSample(HILL_ROAD_SAMPLES, 90, -1078)

export const HILL_PLAZAS = Object.freeze({
  entrance: Object.freeze({
    x: 180,
    z: -975,
    minX: 171.5,
    maxX: 188.5,
    minZ: -991,
    maxZ: -959,
    y: 0.0
  }),
  turnout: Object.freeze({
    x: Number((TURNOUT_ANCHOR.x - TURNOUT_ANCHOR.rx * 9.5).toFixed(2)),
    z: Number((TURNOUT_ANCHOR.z - TURNOUT_ANCHOR.rz * 9.5).toFixed(2)),
    radius: 12.2,
    y: TURNOUT_ANCHOR.y
  }),
  parking: Object.freeze({
    x: 199,
    z: -1162,
    minX: 172,
    maxX: 226,
    minZ: -1176,
    maxZ: -1148,
    y: 46.0
  }),
  summit: Object.freeze({
    x: 206,
    z: -1223,
    minX: 172,
    maxX: 240,
    minZ: -1248,
    maxZ: -1198,
    y: 62.0
  }),
  balconySteps: Object.freeze({
    minX: 239.2,
    maxX: 246.5,
    minZ: -1217,
    maxZ: -1203,
    startY: 62.0,
    endY: 59.5
  }),
  balcony: Object.freeze({
    x: 254,
    z: -1210,
    radius: 14.2,
    y: 59.5
  })
})

function makeStairSegment (x0, y0, z0, x1, y1, z1, halfW = 3.2) {
  const dx = x1 - x0
  const dz = z1 - z0
  const len = Math.hypot(dx, dz) || 1
  return Object.freeze({
    x0,
    y0,
    z0,
    x1,
    y1,
    z1,
    halfW,
    len,
    tx: dx / len,
    tz: dz / len,
    rx: -dz / len,
    rz: dx / len
  })
}

export const HILL_STAIRS = Object.freeze({
  grand: makeStairSegment(200, 46.0, -1175.5, 200, 62.0, -1198.5, 5.6),
  westLandings: Object.freeze([
    Object.freeze({ x: 138, y: 52.0, z: -1198, r: 5.4, name: 'Upper Landing' }),
    Object.freeze({ x: 106, y: 42.0, z: -1186, r: 5.4, name: 'Middle Landing' }),
    Object.freeze({ x: 74, y: 32.0, z: -1173, r: 6.8, name: 'Lower Scenic Zayat' })
  ]),
  westFlights: Object.freeze([
    makeStairSegment(172.5, 62.0, -1208, 138, 52.0, -1198, 3.2),
    makeStairSegment(138, 52.0, -1198, 106, 42.0, -1186, 3.2),
    makeStairSegment(106, 42.0, -1186, 74, 32.0, -1173, 3.2)
  ])
})

function buildSpatialGrid (samples, pad = 20) {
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

const HILL_ROAD_GRID = buildSpatialGrid(HILL_ROAD_SAMPLES, 20)

export function queryHillRoad (x, z, refY = null, maxDist = 20) {
  const cx = Math.floor(x / CELL_SIZE)
  const cz = Math.floor(z / CELL_SIZE)
  const indices = HILL_ROAD_GRID.get(`${cx},${cz}`)
  if (!indices || !indices.length) return null

  let best = null
  let bestScore = Infinity
  for (const idx of indices) {
    const a = HILL_ROAD_SAMPLES[idx]
    const b = HILL_ROAD_SAMPLES[idx + 1]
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
    const halfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * u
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
        halfWidth,
        tx: a.tx + (b.tx - a.tx) * u,
        tz: a.tz + (b.tz - a.tz) * u,
        rx,
        rz
      }
    }
  }
  return best
}

function closestOnSegment (seg, x, z) {
  const vx = seg.x1 - seg.x0
  const vz = seg.z1 - seg.z0
  const l2 = vx * vx + vz * vz
  const t = Math.max(0, Math.min(1, ((x - seg.x0) * vx + (z - seg.z0) * vz) / (l2 || 1)))
  const px = seg.x0 + vx * t
  const pz = seg.z0 + vz * t
  const lat = Math.hypot(x - px, z - pz)
  return {
    t,
    lat,
    y: seg.y0 + (seg.y1 - seg.y0) * t
  }
}

export function queryHillStairs (x, z, refY = null) {
  // 1. Grand Ceremonial Stairway
  const g = HILL_STAIRS.grand
  if (x >= g.x0 - g.halfW && x <= g.x0 + g.halfW && z >= g.z1 && z <= g.z0) {
    const t = Math.max(0, Math.min(1, (g.z0 - z) / (g.z0 - g.z1)))
    const hy = g.y0 + t * (g.y1 - g.y0)
    if (refY == null || refY >= hy - 9) {
      return { y: hy, kind: 'grand', lat: Math.abs(x - g.x0), halfW: g.halfW }
    }
  }

  // 2. Western Saungdan Covered Stairway Landings
  for (const l of HILL_STAIRS.westLandings) {
    const d = Math.hypot(x - l.x, z - l.z)
    if (d <= l.r && (refY == null || refY >= l.y - 8)) {
      return { y: l.y, kind: 'west', lat: d, halfW: l.r }
    }
  }

  // 3. Western Saungdan Covered Stairway Flights
  for (const fl of HILL_STAIRS.westFlights) {
    const hit = closestOnSegment(fl, x, z)
    if (hit.lat <= fl.halfW && (refY == null || refY >= hit.y - 8)) {
      return { y: hit.y, kind: 'west', lat: hit.lat, halfW: fl.halfW }
    }
  }

  return null
}

export function isHillRoadSideGuarded (i, sideSign) {
  const p = HILL_ROAD_SAMPLES[i]
  if (!p) return false
  if (p.z >= -991 || p.y < 1.2) return false
  if (p.x >= 166 && p.z <= -1153) return false
  if (
    sideSign === -1 &&
    Math.hypot(p.x - TURNOUT_ANCHOR.x, p.z - TURNOUT_ANCHOR.z) < 13.5
  ) {
    return false
  }
  return true
}

export function isHillRoadGuardrailSegment (i) {
  return isHillRoadSideGuarded(i, -1) || isHillRoadSideGuarded(i, 1)
}

/**
 * Unified Mandalay Hill ground height + surface kind + proximity sampler.
 * Shared across vehicle physics, player walking/stairs, terrain displacement, and prop exclusion.
 */
export function sampleMandalayHillSurface (x, z, refY = null, rawTerrainFn = null) {
  const b = MANDALAY_HILL_CONFIG.bounds
  const inEntranceZone =
    x >= HILL_PLAZAS.entrance.minX &&
    x <= HILL_PLAZAS.entrance.maxX &&
    z >= HILL_PLAZAS.entrance.minZ - 2 &&
    z <= HILL_PLAZAS.entrance.maxZ + 2
  if (!inEntranceZone && (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ)) {
    return null
  }

  // 1. Flat city-to-hill Welcome Archway junction
  const ep = HILL_PLAZAS.entrance
  if (x >= ep.minX && x <= ep.maxX && z >= ep.minZ && z <= ep.maxZ) {
    return { height: ep.y, surface: 'asphalt', roadDist: 0, hit: null }
  }

  // 2. Summit Su Taung Pyae Pagoda Courtyard (y = 62m)
  const sp = HILL_PLAZAS.summit
  if (
    x >= sp.minX &&
    x <= sp.maxX &&
    z >= sp.minZ &&
    z <= sp.maxZ &&
    (refY == null || refY >= sp.y - 12)
  ) {
    return { height: sp.y, surface: 'plaza', roadDist: 0, hit: null }
  }

  // 3. Steps descending east from Summit Courtyard to Panoramic Balcony
  const bs = HILL_PLAZAS.balconySteps
  if (
    x >= bs.minX &&
    x <= bs.maxX &&
    z >= bs.minZ &&
    z <= bs.maxZ &&
    (refY == null || refY >= bs.endY - 10)
  ) {
    const t = Math.max(0, Math.min(1, (x - bs.minX) / (bs.maxX - bs.minX)))
    return {
      height: bs.startY + (bs.endY - bs.startY) * t,
      surface: 'stairs',
      roadDist: 0,
      hit: null
    }
  }

  // 4. Cantilevered Eastern Panoramic Viewpoint Balcony (y = 59.5m)
  const bp = HILL_PLAZAS.balcony
  if (
    Math.hypot(x - bp.x, z - bp.z) <= bp.radius &&
    (refY == null || refY >= bp.y - 12)
  ) {
    return { height: bp.y, surface: 'plaza', roadDist: 0, hit: null }
  }

  // 5. Walkable Grand & Western Covered Stairways
  const stairHit = queryHillStairs(x, z, refY)
  if (stairHit) {
    return { height: stairHit.y, surface: 'stairs', roadDist: 0, hit: null }
  }

  // 6. Upper Summit Parking & Viewing Plaza (y = 46m)
  const pp = HILL_PLAZAS.parking
  if (
    x >= pp.minX &&
    x <= pp.maxX &&
    z >= pp.minZ &&
    z <= pp.maxZ &&
    (refY == null || refY >= pp.y - 10)
  ) {
    return { height: pp.y, surface: 'plaza', roadDist: 0, hit: null }
  }

  // 7. Mid-Hill Scenic Turnout Lookout (y = 24.5m)
  const tp = HILL_PLAZAS.turnout
  if (
    Math.hypot(x - tp.x, z - tp.z) <= tp.radius &&
    (refY == null || refY >= tp.y - 10)
  ) {
    return { height: tp.y, surface: 'plaza', roadDist: 0, hit: null }
  }

  // 8. Continuous Serpentine Mountain Road
  const roadHit = queryHillRoad(x, z, refY, 18)
  const roadDist = roadHit ? roadHit.dist : 99
  if (roadHit && roadHit.dist <= roadHit.halfWidth + 0.55) {
    return {
      height: roadHit.y,
      surface: 'asphalt',
      roadDist: roadHit.dist,
      halfWidth: roadHit.halfWidth,
      hit: roadHit
    }
  }

  // 9. Blended natural hillside & cut/fill road corridors
  let baseH = rawTerrainFn ? rawTerrainFn(x, z) : 0

  if (roadHit && roadHit.dist < roadHit.halfWidth + 12.5) {
    const edgeD = Math.max(0, roadHit.dist - roadHit.halfWidth)
    const w = 1 - smoothstep(0.35, 12.5, edgeD)
    baseH = baseH + (roadHit.y - 0.14 - baseH) * w
  }

  // Blend around Summit Plaza, Parking Plaza & Balcony edges so terrain buttresses them cleanly
  if (x >= sp.minX - 14 && x <= sp.maxX + 16 && z >= sp.minZ - 14 && z <= sp.maxZ + 12) {
    const dx = Math.max(0, x < sp.minX ? sp.minX - x : x > sp.maxX ? x - sp.maxX : 0)
    const dz = Math.max(0, z < sp.minZ ? sp.minZ - z : z > sp.maxZ ? z - sp.maxZ : 0)
    const d = Math.hypot(dx, dz)
    if (d > 0 && d < 14) {
      const w = 1 - smoothstep(0, 14, d)
      baseH = baseH + (sp.y - 0.9 - baseH) * w
    }
  }

  if (x >= pp.minX - 12 && x <= pp.maxX + 12 && z >= pp.minZ - 12 && z <= pp.maxZ + 12) {
    const dx = Math.max(0, x < pp.minX ? pp.minX - x : x > pp.maxX ? x - pp.maxX : 0)
    const dz = Math.max(0, z < pp.minZ ? pp.minZ - z : z > pp.maxZ ? z - pp.maxZ : 0)
    const d = Math.hypot(dx, dz)
    if (d > 0 && d < 12) {
      const w = 1 - smoothstep(0, 12, d)
      baseH = baseH + (pp.y - 0.85 - baseH) * w
    }
  }

  // Support slope beneath Grand Stairway and Western Saungdan landings
  const gs = HILL_STAIRS.grand
  if (x >= gs.x0 - 12 && x <= gs.x0 + 12 && z >= gs.z1 - 4 && z <= gs.z0 + 4) {
    const lat = Math.max(0, Math.abs(x - gs.x0) - gs.halfW)
    const t = Math.max(0, Math.min(1, (gs.z0 - z) / (gs.z0 - gs.z1)))
    const targetStairH = gs.y0 + t * (gs.y1 - gs.y0) - 0.55
    const w = 1 - smoothstep(0, 7.5, lat)
    baseH = baseH + (targetStairH - baseH) * w
  }

  const tpDist = Math.hypot(x - tp.x, z - tp.z)
  if (tpDist < tp.radius + 9) {
    const w = 1 - smoothstep(tp.radius, tp.radius + 9, tpDist)
    baseH = baseH + (tp.y - 0.65 - baseH) * w
  }

  return {
    height: Math.max(0, baseH),
    surface: 'terrain',
    roadDist,
    hit: roadHit
  }
}

/**
 * Prevents vehicles from falling over exposed mountain guardrails, turnout outer rim,
 * or Summit Parking parapets while keeping smooth curve sliding and open entrances.
 */
export function enforceMandalayHillGuardrails (x, z, prevX, prevZ, radius = 1.6, refY = null) {
  const b = MANDALAY_HILL_CONFIG.bounds
  if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) {
    return { x, z, blocked: false }
  }

  // 1. Summit Parking Plaza perimeter & stair barrier (allow open road mouth on West side x=172, z in [-1168..-1156])
  const pp = HILL_PLAZAS.parking
  if (
    refY != null &&
    refY >= pp.y - 6 &&
    prevX >= pp.minX - 2 &&
    prevX <= pp.maxX + 1 &&
    prevZ >= pp.minZ - 1 &&
    prevZ <= pp.maxZ + 1
  ) {
    const pad = Math.min(1.5, Math.max(0.8, radius * 0.45))
    let cx = x
    let cz = z
    let hit = false
    if (cx > pp.maxX - pad) {
      cx = pp.maxX - pad
      hit = true
    }
    if (cz > pp.maxZ - pad) {
      cz = pp.maxZ - pad
      hit = true
    }
    if (cz < pp.minZ + pad) {
      cz = pp.minZ + pad
      hit = true
    }
    if (cx < pp.minX + pad && Math.abs(cz + 1162) > 5.8) {
      cx = pp.minX + pad
      hit = true
    }
    if (hit) return { x: cx, z: cz, blocked: true }
  }

  const prevHit = queryHillRoad(prevX, prevZ, refY, BASE_HALF + 3.5)
  const hit = queryHillRoad(x, z, refY, BASE_HALF + 5.5)

  // 2. Mid-Hill Scenic Turnout outer rim (only enforced outside the main highway carriageway)
  const tp = HILL_PLAZAS.turnout
  const prevTpD = Math.hypot(prevX - tp.x, prevZ - tp.z)
  const tpD = Math.hypot(x - tp.x, z - tp.z)
  const limitTpR = tp.radius - Math.min(1.2, Math.max(0.7, radius * 0.35))
  const onMainCarriageway = hit && hit.dist <= hit.halfWidth + 0.65
  if (
    !onMainCarriageway &&
    refY != null &&
    refY >= tp.y - 5 &&
    prevTpD <= tp.radius + 0.4 &&
    tpD > limitTpR
  ) {
    const ang = Math.atan2(z - tp.z, x - tp.x)
    return {
      x: tp.x + Math.cos(ang) * limitTpR,
      z: tp.z + Math.sin(ang) * limitTpR,
      blocked: true
    }
  }

  // 3. Serpentine Highway Guardrails
  if (!prevHit || !hit) return { x, z, blocked: false }
  if (!isHillRoadGuardrailSegment(hit.idx)) return { x, z, blocked: false }

  const railLimit = hit.halfWidth + 0.15 - Math.min(1.0, radius * 0.35)
  if (Math.abs(prevHit.signedLat) <= prevHit.halfWidth + 1.2 && Math.abs(hit.signedLat) > railLimit) {
    const sign = Math.sign(hit.signedLat) || 1
    if (!isHillRoadSideGuarded(hit.idx, sign)) {
      return { x, z, blocked: false }
    }
    return {
      x: hit.x + hit.rx * sign * railLimit,
      z: hit.z + hit.rz * sign * railLimit,
      blocked: true
    }
  }

  return { x, z, blocked: false }
}
