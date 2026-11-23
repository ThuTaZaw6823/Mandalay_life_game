/**
 * Mandalay Life V11 — GTA-Style 3D City & Night Neon Remaster.
 * Adds downtown glass skyscrapers with night-lit window grids and rooftop beacons,
 * glowing neon billboards, overhead avenue gantries, covered bus stops,
 * double-yellow avenue lines, sidewalk street furniture, and wet-road rain reflections.
 *
 * Install AFTER installV92Environment(World) and BEFORE installV102AirportProtection(World).
 */
import * as THREE from 'three'
import { ROADS_X, ROADS_Z, RIVER } from './world.js'
import { PALACE, ROOFTOPS, inPalaceSquare } from './v5layout.js'
import {
  MANDALAY_HILL_CONFIG,
  MANDALAY_OVERLOOK,
  mandalayHillHeightAt,
  enforceMandalayHillGuardrails,
  buildMandalayHillComplex,
  updateMandalayHillTime,
  updateMandalayHillWeather
} from './mandalay-hill/index.js'

const AIRPORT_BOX = { minX: 255, maxX: 635, minZ: -655, maxZ: 255 }
export { MANDALAY_OVERLOOK }
export const hillHeightAt = mandalayHillHeightAt
export const DOWNTOWN_VISTA_DECK = Object.freeze({ x: -18, z: -365, y: 12.5, w: 20, d: 12 })

const BOX_GEO = new THREE.BoxGeometry(1, 1, 1)
const CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)
const SPHERE_GEO = new THREE.SphereGeometry(0.5, 10, 8)
const CONE_GEO = new THREE.ConeGeometry(0.5, 1, 7)
const MTN_CONE_GEO = new THREE.ConeGeometry(0.5, 1, 18)
const ROCK_GEO = new THREE.IcosahedronGeometry(0.5, 1)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const TMP_MAT = new THREE.Matrix4()
const TMP_POS = new THREE.Vector3()
const TMP_QUAT = new THREE.Quaternion()
const TMP_SCALE = new THREE.Vector3()

function seeded (seed = 0x563131) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function inAirport (x, z, pad = 0) {
  return (
    x > AIRPORT_BOX.minX - pad &&
    x < AIRPORT_BOX.maxX + pad &&
    z > AIRPORT_BOX.minZ - pad &&
    z < AIRPORT_BOX.maxZ + pad
  )
}

function lotClearOfRoads (x, z, w, d, margin = 12) {
  const ex = w / 2 + margin
  const ez = d / 2 + margin
  if (ROADS_X.some(rx => Math.abs(x - rx) < ex)) return false
  if (ROADS_Z.some(rz => Math.abs(z - rz) < ez)) return false
  return true
}

function nearProtectedPoints (world, x, z, pad = 0) {
  if (inAirport(x, z, pad) || inPalaceSquare(x, z, pad + 20)) return true
  if (ROOFTOPS.some(p => Math.hypot(x - p.x, z - p.z) < 48 + pad)) return true
  if (Math.hypot(x - world.plot.x, z - world.plot.z) < 38 + pad) return true
  if (Math.hypot(x - world.depot.x, z - world.depot.z) < 32 + pad) return true
  if (Math.hypot(x - world.plaza.x, z - world.plaza.z) < 42 + pad) return true
  if (world.destinations.some(p => Math.hypot(x - p.x, z - p.z) < 22 + pad)) return true
  if (world.doors?.some(d => Math.hypot(x - d.x, z - d.z) < 12 + pad)) return true
  return false
}

function protectSpawn (x, z, w, d) {
  const spots = [{ x: 0, z: 16 }]
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = JSON.parse(localStorage.getItem('mandalay-life-v7-progress') || '{}')
      const p = saved?.player
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) spots.push(p)
    }
  } catch {}
  return spots.some(
    p => Math.abs(x - p.x) < w / 2 + 12 && Math.abs(z - p.z) < d / 2 + 12
  )
}

function boxesClear (world, x, z, w, d, pad = 3) {
  return !world.obstacles.some(
    o =>
      x + w / 2 + pad > o.minX &&
      x - w / 2 - pad < o.maxX &&
      z + d / 2 + pad > o.minZ &&
      z - d / 2 - pad < o.maxZ
  )
}

function createFacadeTextures (palette) {
  if (typeof document === 'undefined') {
    return {
      map: null,
      emissiveMap: null
    }
  }
  const size = 256
  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = size
  colorCanvas.height = size
  const cctx = colorCanvas.getContext('2d')

  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = size
  glowCanvas.height = size
  const gctx = glowCanvas.getContext('2d')

  cctx.fillStyle = palette.frame
  cctx.fillRect(0, 0, size, size)
  gctx.fillStyle = '#000000'
  gctx.fillRect(0, 0, size, size)

  const cols = 8
  const rows = 12
  const cw = size / cols
  const rh = size / rows
  const rng = seeded(palette.seed)

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 3
      const y = r * rh + 3
      const w = cw - 6
      const h = rh - 6
      const lit = rng() > 0.34
      cctx.fillStyle = lit ? palette.glassLit : palette.glassDark
      cctx.fillRect(x, y, w, h)

      // Vertical window highlight sheen
      cctx.fillStyle = 'rgba(255,255,255,0.12)'
      cctx.fillRect(x + 2, y + 2, 4, h - 4)

      if (lit) {
        gctx.fillStyle = rng() > 0.7 ? palette.glowAlt : palette.glowMain
        gctx.fillRect(x + 1, y + 1, w - 2, h - 2)
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping

  const emissiveMap = new THREE.CanvasTexture(glowCanvas)
  emissiveMap.colorSpace = THREE.SRGBColorSpace
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping

  return { map, emissiveMap }
}

function createSignTexture (title, subtitle, accentHex, bgTop, bgBot) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 192
  const ctx = canvas.getContext('2d')

  const grad = ctx.createLinearGradient(0, 0, 512, 192)
  grad.addColorStop(0, bgTop)
  grad.addColorStop(1, bgBot)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 192)

  // Subtle scanline / grid aesthetic
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  for (let y = 0; y < 192; y += 12) ctx.fillRect(0, y, 512, 2)

  // Glowing frame
  ctx.strokeStyle = accentHex
  ctx.lineWidth = 8
  ctx.strokeRect(10, 10, 492, 172)

  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 36px system-ui, Arial, sans-serif'
  ctx.fillText(title, 256, 76, 460)

  ctx.fillStyle = accentHex
  ctx.font = '800 22px system-ui, Arial, sans-serif'
  ctx.fillText(subtitle, 256, 128, 460)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createGantryTexture (topText, bottomText) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#0f4c3a'
  ctx.fillRect(0, 0, 512, 128)
  ctx.strokeStyle = '#e8f5ee'
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 496, 112)

  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '800 28px system-ui, Arial, sans-serif'
  ctx.fillText(topText, 256, 45, 470)

  ctx.fillStyle = '#ffd166'
  ctx.font = '800 24px system-ui, Arial, sans-serif'
  ctx.fillText(bottomText, 256, 89, 470)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function addMesh (parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, cast = false) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.scale.set(sx, sy, sz)
  m.castShadow = cast
  m.receiveShadow = true
  parent.add(m)
  return m
}

function createGtaSkyscrapers (world, state) {
  const root = new THREE.Group()
  root.name = 'V11_GTA_SKYSCRAPERS'
  world.city.add(root)

  const palettes = [
    {
      name: 'Mandalay Skyline Plaza',
      frame: '#1d2936',
      glassLit: '#79b8cf',
      glassDark: '#233b4d',
      glowMain: '#ffe7ad',
      glowAlt: '#80e5ff',
      neon: 0x00f0ff,
      seed: 101
    },
    {
      name: 'Royal Apex Tower',
      frame: '#23202b',
      glassLit: '#8aa4c8',
      glassDark: '#2a2e42',
      glowMain: '#ffd48a',
      glowAlt: '#ff8cc8',
      neon: 0xff2a85,
      seed: 202
    },
    {
      name: 'Golden Gate Exchange',
      frame: '#222b29',
      glassLit: '#86c5b8',
      glassDark: '#243c39',
      glowMain: '#ffe099',
      glowAlt: '#9fffe0',
      neon: 0xffb800,
      seed: 303
    },
    {
      name: 'Irrawaddy Finance Center',
      frame: '#1c2432',
      glassLit: '#83b7df',
      glassDark: '#1f324a',
      glowMain: '#d9f2ff',
      glowAlt: '#ffe3a8',
      neon: 0x38bdf8,
      seed: 404
    }
  ]

  const facadeMaterials = palettes.map(p => {
    const { map, emissiveMap } = createFacadeTextures(p)
    if (map) {
      map.repeat.set(2, 4)
      emissiveMap.repeat.set(2, 4)
    }
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.18,
      metalness: 0.58
    })
    state.windowMaterials.push(mat)
    return mat
  })

  const steelDark = new THREE.MeshStandardMaterial({ color: 0x202730, roughness: 0.5, metalness: 0.55 })
  const steelTrim = new THREE.MeshStandardMaterial({ color: 0x6c7c8c, roughness: 0.35, metalness: 0.65 })
  const lobbyGlow = new THREE.MeshStandardMaterial({
    color: 0x9fd3e0,
    emissive: 0xffd794,
    emissiveIntensity: 0.25,
    roughness: 0.2,
    metalness: 0.4
  })
  state.windowMaterials.push(lobbyGlow)

  const neonMats = palettes.map(p => {
    const m = new THREE.MeshStandardMaterial({
      color: p.neon,
      emissive: p.neon,
      emissiveIntensity: 0.45,
      roughness: 0.25
    })
    state.neonMaterials.push(m)
    return m
  })

  // Candidate blocks in downtown/midtown rings around the central core
  const rng = seeded(0x711001)
  const xx = ROADS_X.slice(0, -1).map(x => x + 33)
  const zz = ROADS_Z.slice(0, -1).map(z => z + 33)
  const candidates = []
  for (const x of xx) {
    for (const z of zz) {
      if (Math.abs(x) > 650 || z < -550 || z > 700) continue
      const ringDist = Math.hypot(x - 15, z - 120)
      if (ringDist < 90) continue
      candidates.push({ x, z, score: Math.abs(ringDist - 280) + rng() * 80 })
    }
  }
  candidates.sort((a, b) => a.score - b.score)

  const placed = []
  const maxTowers = state.mobile ? 8 : 13
  const subOffsets = [
    [0, 0], [-11, -11], [11, 11], [-11, 11], [11, -11],
    [0, 11], [0, -11], [11, 0], [-11, 0]
  ]

  for (const cand of candidates) {
    if (placed.length >= maxTowers) break
    for (const [ox, oz] of subOffsets) {
      const tx = cand.x + ox
      const tz = cand.z + oz
      const w = 15 + Math.floor(rng() * 4)
      const d = 15 + Math.floor(rng() * 4)
      if (placed.some(p => Math.hypot(p.x - tx, p.z - tz) < 70)) continue
      if (nearProtectedPoints(world, tx, tz, w / 2 + 6)) continue
      if (!lotClearOfRoads(tx, tz, w, d, 10)) continue
      if (protectSpawn(tx, tz, w, d)) continue
      if (!boxesClear(world, tx, tz, w, d, 2.2)) continue

      const idx = placed.length % palettes.length
      const spec = palettes[idx]
      const h = 44 + Math.floor(rng() * 7) * 4.5
      const podiumH = 5.4
      const upperH = h * 0.24
      const midH = h - podiumH - upperH

      const g = new THREE.Group()
      g.position.set(tx, 0, tz)
      root.add(g)

      // Podium & illuminated commercial lobby
      addMesh(g, BOX_GEO, steelDark, 0, podiumH / 2, 0, w + 1.2, podiumH, d + 1.2, true)
      addMesh(g, BOX_GEO, lobbyGlow, 0, podiumH * 0.45, d / 2 + 0.65, w * 0.78, podiumH * 0.65, 0.2)
      addMesh(g, BOX_GEO, lobbyGlow, 0, podiumH * 0.45, -d / 2 - 0.65, w * 0.78, podiumH * 0.65, 0.2)
      addMesh(g, BOX_GEO, steelTrim, 0, 3.4, d / 2 + 1.35, 6.4, 0.32, 1.8)
      addMesh(g, BOX_GEO, steelDark, 0, 1.55, d / 2 + 0.72, 2.8, 3.1, 0.22)

      // Main glass curtain-wall shaft
      addMesh(g, BOX_GEO, facadeMaterials[idx], 0, podiumH + midH / 2, 0, w, midH, d, true)

      // Setback upper tier
      const uw = w * 0.78
      const ud = d * 0.78
      addMesh(g, BOX_GEO, steelTrim, 0, podiumH + midH + 0.3, 0, w + 0.5, 0.6, d + 0.5)
      addMesh(g, BOX_GEO, facadeMaterials[idx], 0, podiumH + midH + upperH / 2, 0, uw, upperH, ud, true)

      // Vertical GTA neon accent strips on tower corners
      const neonMat = neonMats[idx]
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addMesh(
            g,
            BOX_GEO,
            neonMat,
            sx * (w / 2 + 0.08),
            podiumH + midH / 2,
            sz * (d / 2 + 0.08),
            0.26,
            midH,
            0.26
          )
        }
      }
      // Crown neon halo ring
      addMesh(g, BOX_GEO, neonMat, 0, h - 0.3, ud / 2 + 0.14, uw + 0.2, 0.42, 0.18)
      addMesh(g, BOX_GEO, neonMat, 0, h - 0.3, -ud / 2 - 0.14, uw + 0.2, 0.42, 0.18)
      addMesh(g, BOX_GEO, neonMat, uw / 2 + 0.14, h - 0.3, 0, 0.18, 0.42, ud + 0.2)
      addMesh(g, BOX_GEO, neonMat, -uw / 2 - 0.14, h - 0.3, 0, 0.18, 0.42, ud + 0.2)

      // Rooftop mechanical penthouse + spire + aviation warning beacon
      addMesh(g, BOX_GEO, steelDark, 0, h + 1.3, 0, uw * 0.5, 2.6, ud * 0.5)
      addMesh(g, CYL_GEO, steelTrim, 0, h + 5.6, 0, 0.36, 6.2, 0.36)
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false })
      const beacon = addMesh(g, SPHERE_GEO, beaconMat, 0, h + 8.9, 0, 0.72, 0.72, 0.72)
      state.beacons.push({ mesh: beacon, mat: beaconMat, phase: placed.length * 1.17 })

      world.addObstacle(tx, tz, w + 1.2, d + 1.2, 0.2, h + 4)
      world.doors.push({
        x: tx,
        z: tz + d / 2 + 1.6,
        name: spec.name,
        kind: 'building',
        floors: 6,
        mixed: true
      })
      placed.push({ x: tx, z: tz, w, d, h })
      state.skyscraperSpots.push({ x: tx, z: tz, w, d })
      break
    }
  }
  return placed.length
}

function createNeonBillboardsAndGantries (world, state) {
  const root = new THREE.Group()
  root.name = 'V11_NEON_BILLBOARDS_AND_GANTRIES'
  world.city.add(root)

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x26313b, roughness: 0.55, metalness: 0.5 })
  const billboardSpecs = [
    { title: 'MANDALAY AIRWAYS', sub: 'FLY THE NEW V10 JET FLEET', accent: '#00f0ff', nhex: 0x00f0ff, t: '#0f2238', b: '#134e6f' },
    { title: 'IRRAWADDY MOTORS', sub: 'V11 TURBO EDITION · TEST DRIVE', accent: '#ff3b8d', nhex: 0xff2a85, t: '#260d26', b: '#5c1444' },
    { title: 'ROYAL SKYLINE TOWER', sub: 'DOWNTOWN LUXURY PENTHOUSES', accent: '#ffd166', nhex: 0xffb800, t: '#261b0c', b: '#523815' },
    { title: 'ZAY CHO MEGA MALL', sub: 'OPEN 24H · NIGHT MARKET & TECH', accent: '#4ade80', nhex: 0x4ade80, t: '#0b291d', b: '#144d38' },
    { title: 'GOLDEN PALACE CLUB', sub: 'MANDALAY NIGHTLIFE DISTRICT', accent: '#ff8fab', nhex: 0xff4d8d, t: '#20102b', b: '#4c1854' },
    { title: 'MANDALAY DIGITAL', sub: 'CITY FIBER · 5G EVERYWHERE', accent: '#38bdf8', nhex: 0x38bdf8, t: '#0b1d33', b: '#163b63' }
  ]

  // 1. Rooftop neon billboards on existing mid-rise downtown buildings
  const roofCandidates = world.tallObstacles.filter(b => {
    const cx = (b.minX + b.maxX) / 2
    const cz = (b.minZ + b.maxZ) / 2
    const w = b.maxX - b.minX
    const d = b.maxZ - b.minZ
    return (
      b.height >= 14 &&
      b.height <= 30 &&
      w >= 10 &&
      d >= 10 &&
      Math.abs(cx) < 420 &&
      cz > -340 &&
      cz < 520 &&
      !inAirport(cx, cz, 12) &&
      !inPalaceSquare(cx, cz, 15) &&
      !ROOFTOPS.some(p => Math.hypot(cx - p.x, cz - p.z) < 35)
    )
  })

  const placedBillboards = []
  const maxRooftopBoards = state.mobile ? 5 : 8
  for (let i = 0; i < roofCandidates.length && placedBillboards.length < maxRooftopBoards; i += 3) {
    const b = roofCandidates[i]
    const cx = (b.minX + b.maxX) / 2
    const cz = (b.minZ + b.maxZ) / 2
    if (placedBillboards.some(p => Math.hypot(p.x - cx, p.z - cz) < 85)) continue

    const spec = billboardSpecs[placedBillboards.length % billboardSpecs.length]
    const tex = createSignTexture(spec.title, spec.sub, spec.accent, spec.t, spec.b)
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.25,
      roughness: 0.35
    })
    const frameMat = new THREE.MeshStandardMaterial({
      color: spec.nhex,
      emissive: spec.nhex,
      emissiveIntensity: 0.55,
      roughness: 0.2
    })
    state.billboardMaterials.push(faceMat)
    state.neonMaterials.push(frameMat)

    const bg = new THREE.Group()
    bg.position.set(cx, b.height - 0.9, cz)
    if (placedBillboards.length % 2 === 1) bg.rotation.y = Math.PI / 2
    root.add(bg)

    addMesh(bg, CYL_GEO, steelMat, -4.2, 2.1, 0, 0.28, 4.2, 0.28)
    addMesh(bg, CYL_GEO, steelMat, 4.2, 2.1, 0, 0.28, 4.2, 0.28)
    addMesh(bg, BOX_GEO, steelMat, 0, 4.4, 0, 12.6, 5.2, 0.4)
    addMesh(bg, BOX_GEO, frameMat, 0, 4.4, 0, 13.0, 5.6, 0.28)
    addMesh(bg, BOX_GEO, faceMat, 0, 4.4, 0.23, 12.1, 4.6, 0.06)
    addMesh(bg, BOX_GEO, faceMat, 0, 4.4, -0.23, 12.1, 4.6, 0.06)

    placedBillboards.push({ x: cx, z: cz })
  }

  // 2. High-clearance overhead avenue gantries across major roads
  const gantrySpecs = [
    { axis: 'z', x: -18, z: -207, top: '▲ ROYAL PALACE  •  NORTH CITY', bot: '← IRRAWADDY RIVER   |   AIRFIELD →' },
    { axis: 'z', x: -18, z: 57, top: '▲ ZAY CHO PLAZA  •  DOWNTOWN', bot: '← WEST MARKET   |   DELIVERY DEPOT →' },
    { axis: 'z', x: 246, z: -273, top: '▲ AIRPORT TERMINAL  •  A1–A5', bot: 'HELIPADS H1–H5   |   EXIT RIGHT →' },
    { axis: 'z', x: 246, z: 189, top: '▲ DOWNTOWN SKYLINE', bot: '← ZAY CHO   |   RUNWAY SOUTH →' },
    { axis: 'x', x: -117, z: 90, top: '← IRRAWADDY RIVERSIDE', bot: '▲ CITY CENTER   |   AIRPORT EAST →' },
    { axis: 'x', x: 147, z: -174, top: '← ROYAL PALACE  •  MOAT', bot: 'EAST EXPRESSWAY   •   AIRFIELD →' }
  ]

  for (const gs of gantrySpecs) {
    if (inAirport(gs.x, gs.z, 4) || inPalaceSquare(gs.x, gs.z, 10)) continue
    const gg = new THREE.Group()
    gg.position.set(gs.x, 0, gs.z)
    if (gs.axis === 'x') gg.rotation.y = Math.PI / 2
    root.add(gg)

    // Pillars stand on sidewalk edges (±10.1m), safely outside the 13m driving lanes
    for (const sx of [-10.1, 10.1]) {
      addMesh(gg, CYL_GEO, steelMat, sx, 4.4, 0, 0.42, 8.8, 0.42, true)
    }
    addMesh(gg, BOX_GEO, steelMat, 0, 8.5, 0, 20.6, 0.48, 0.56, true)

    const gTex = createGantryTexture(gs.top, gs.bot)
    const gMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gTex,
      emissive: 0xffffff,
      emissiveMap: gTex,
      emissiveIntensity: 0.16,
      roughness: 0.4
    })
    state.billboardMaterials.push(gMat)

    addMesh(gg, BOX_GEO, steelMat, 0, 8.6, 0, 11.4, 2.7, 0.34)
    addMesh(gg, BOX_GEO, gMat, 0, 8.6, 0.2, 11.0, 2.35, 0.06)
    addMesh(gg, BOX_GEO, gMat, 0, 8.6, -0.2, 11.0, 2.35, 0.06)
  }
}

function addInstancedPropBatch (parent, geo, mat, entries, cast = false) {
  if (!entries.length) return null
  const mesh = new THREE.InstancedMesh(geo, mat, entries.length)
  mesh.frustumCulled = false
  mesh.castShadow = cast
  mesh.receiveShadow = true
  for (let i = 0; i < entries.length; i++) {
    const [x, y, z, sx, sy, sz, rotY = 0] = entries[i]
    TMP_QUAT.setFromAxisAngle(Y_AXIS, rotY)
    TMP_POS.set(x, y, z)
    TMP_SCALE.set(sx, sy, sz)
    TMP_MAT.compose(TMP_POS, TMP_QUAT, TMP_SCALE)
    mesh.setMatrixAt(i, TMP_MAT)
  }
  mesh.instanceMatrix.needsUpdate = true
  parent.add(mesh)
  return mesh
}

function createStreetPropsAndMarkings (world, state) {
  const root = new THREE.Group()
  root.name = 'V11_STREET_PROPS_AND_MARKINGS'
  world.city.add(root)

  const mainX = ROADS_X.filter((x, i) => i % 4 === 0 && x > -490 && x < 610)
  const mainZ = ROADS_Z.filter((z, i) => i % 4 === 0 && z > -480 && z < 610)
  const nearRoad = (v, list) => list.some(p => Math.abs(v - p) < 14)

  const canPlaceSidewalkProp = (x, z, r = 1.2) => {
    if (inAirport(x, z, 2) || inPalaceSquare(x, z, 15)) return false
    if (Math.abs(x) > 820 || Math.abs(z) > 870) return false
    if (nearRoad(x, ROADS_X) && nearRoad(z, ROADS_Z)) return false
    if (world.doors?.some(d => Math.hypot(x - d.x, z - d.z) < 4.5)) return false
    return !world.obstacles.some(
      b => x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r
    )
  }

  // 1. Double-yellow center lines on main avenues (clear of junctions, palace & airfield)
  const yellowLines = []
  const spanClear = (x1, z1, x2, z2) =>
    !inAirport(x1, z1, 6) &&
    !inAirport(x2, z2, 6) &&
    !inPalaceSquare(x1, z1, 8) &&
    !inPalaceSquare(x2, z2, 8)

  for (const x of mainX) {
    for (let i = 0; i < ROADS_Z.length - 1; i++) {
      const a = ROADS_Z[i]
      const b = ROADS_Z[i + 1]
      if (b - a !== 66) continue
      const midZ = (a + b) / 2
      if (!spanClear(x, a + 12, x, b - 12) || inAirport(x, midZ, 6) || inPalaceSquare(x, midZ, 8)) continue
      if (Math.abs(x) > 820 || Math.abs(midZ) > 880) continue
      for (const ox of [-0.26, 0.26]) {
        yellowLines.push([x + ox, 0.098, midZ, 0.18, 0.014, 39])
      }
    }
  }
  for (const z of mainZ) {
    for (let i = 0; i < ROADS_X.length - 1; i++) {
      const a = ROADS_X[i]
      const b = ROADS_X[i + 1]
      if (b - a !== 66) continue
      const midX = (a + b) / 2
      if (!spanClear(a + 12, z, b - 12, z) || inAirport(midX, z, 6) || inPalaceSquare(midX, z, 8)) continue
      if (Math.abs(midX) > 820 || Math.abs(z) > 880) continue
      for (const oz of [-0.26, 0.26]) {
        yellowLines.push([midX, 0.098, z + oz, 39, 0.014, 0.18])
      }
    }
  }
  addInstancedPropBatch(
    root,
    BOX_GEO,
    new THREE.MeshStandardMaterial({ color: 0xf4b932, roughness: 0.85 }),
    yellowLines
  )

  // 2. Covered bus stops, fire hydrants, trash bins, bollards & neon kiosks
  const shelterPosts = []
  const shelterRoofs = []
  const shelterGlass = []
  const shelterBenches = []
  const shelterAds = []

  const hydrants = []
  const hydrantCaps = []
  const bins = []
  const bollards = []
  const kioskBodies = []
  const kioskScreens = []

  const addBusStop = (x, z, rotY) => {
    const dx = Math.cos(rotY)
    const dz = -Math.sin(rotY)
    const nx = Math.sin(rotY)
    const nz = Math.cos(rotY)
    shelterRoofs.push([x, 2.72, z, 4.6, 0.18, 1.9, rotY])
    shelterPosts.push([x - dx * 2.1 - nx * 0.75, 1.35, z - dz * 2.1 - nz * 0.75, 0.12, 2.7, 0.12, rotY])
    shelterPosts.push([x + dx * 2.1 - nx * 0.75, 1.35, z + dz * 2.1 - nz * 0.75, 0.12, 2.7, 0.12, rotY])
    shelterGlass.push([x - nx * 0.78, 1.4, z - nz * 0.78, 4.1, 2.3, 0.08, rotY])
    shelterBenches.push([x - nx * 0.25, 0.52, z - nz * 0.25, 2.8, 0.14, 0.62, rotY])
    shelterAds.push([x + dx * 2.15, 1.45, z + dz * 2.15, 0.22, 2.2, 1.5, rotY])
  }

  const maxBusStops = state.mobile ? 10 : 18
  let busStopCount = 0

  for (const x of mainX) {
    for (let i = 0; i < ROADS_Z.length - 1; i++) {
      const a = ROADS_Z[i]
      if (ROADS_Z[i + 1] - a !== 66) continue
      // Place bus stop at step=24 (clear of V92 streetlights at 14, 33, 52)
      const side = i % 2 === 0 ? -1 : 1
      const bx = x + side * 10.4
      const bz = a + 24
      if (busStopCount < maxBusStops && i % 2 === 0 && canPlaceSidewalkProp(bx, bz, 2.5)) {
        addBusStop(bx, bz, side > 0 ? -Math.PI / 2 : Math.PI / 2)
        busStopCount++
      }

      // Fire hydrant near block corner + trash bin mid-block
      const hx = x - side * 9.5
      const hz = a + 12
      if (canPlaceSidewalkProp(hx, hz, 0.8)) {
        hydrants.push([hx, 0.42, hz, 0.28, 0.84, 0.28])
        hydrantCaps.push([hx, 0.88, hz, 0.34, 0.14, 0.34])
      }
      const kx = x + side * 9.8
      const kz = a + 43
      if (Math.abs(x) < 350 && Math.abs(kz) < 420 && canPlaceSidewalkProp(kx, kz, 1.2)) {
        if ((i + Math.abs(x)) % 3 === 0) {
          kioskBodies.push([kx, 1.05, kz, 1.15, 2.1, 0.9])
          kioskScreens.push([kx - side * 0.47, 1.2, kz, 0.06, 1.1, 0.72])
        } else {
          bins.push([kx, 0.48, kz, 0.56, 0.96, 0.56])
        }
      }
      if (Math.abs(x) < 350 && Math.abs(a) < 420) {
        const bolX = x + side * 9.2
        for (const step of [19, 47]) {
          if (canPlaceSidewalkProp(bolX, a + step, 0.5)) {
            bollards.push([bolX, 0.42, a + step, 0.16, 0.84, 0.16])
          }
        }
      }
    }
  }

  for (const z of mainZ) {
    for (let i = 0; i < ROADS_X.length - 1; i++) {
      const a = ROADS_X[i]
      if (ROADS_X[i + 1] - a !== 66) continue
      const side = i % 2 === 0 ? -1 : 1
      const bx = a + 42
      const bz = z + side * 10.4
      if (busStopCount < maxBusStops && i % 3 === 0 && canPlaceSidewalkProp(bx, bz, 2.5)) {
        addBusStop(bx, bz, side > 0 ? Math.PI : 0)
        busStopCount++
      }
    }
  }

  const shelterPostMat = new THREE.MeshStandardMaterial({ color: 0x26343d, roughness: 0.45, metalness: 0.6 })
  const shelterGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.12,
    metalness: 0.45,
    transparent: true,
    opacity: 0.62
  })
  const benchMat = new THREE.MeshStandardMaterial({ color: 0xb67a44, roughness: 0.75 })
  const adMat = new THREE.MeshStandardMaterial({
    color: 0xe6fbff,
    emissive: 0x00e1ff,
    emissiveIntensity: 0.3,
    roughness: 0.25
  })
  const kioskScreenMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c2,
    emissive: 0xffa62b,
    emissiveIntensity: 0.35,
    roughness: 0.25
  })
  state.neonMaterials.push(adMat, kioskScreenMat)

  addInstancedPropBatch(root, BOX_GEO, shelterPostMat, shelterPosts, true)
  addInstancedPropBatch(root, BOX_GEO, shelterPostMat, shelterRoofs, true)
  addInstancedPropBatch(root, BOX_GEO, shelterGlassMat, shelterGlass)
  addInstancedPropBatch(root, BOX_GEO, benchMat, shelterBenches)
  addInstancedPropBatch(root, BOX_GEO, adMat, shelterAds)

  addInstancedPropBatch(
    root,
    CYL_GEO,
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }),
    hydrants,
    true
  )
  addInstancedPropBatch(
    root,
    CYL_GEO,
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.7 }),
    hydrantCaps
  )
  addInstancedPropBatch(
    root,
    CYL_GEO,
    new THREE.MeshStandardMaterial({ color: 0x2a4f46, roughness: 0.65 }),
    bins
  )
  addInstancedPropBatch(
    root,
    CYL_GEO,
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.65 }),
    bollards
  )
  addInstancedPropBatch(
    root,
    BOX_GEO,
    new THREE.MeshStandardMaterial({ color: 0x1e2b37, roughness: 0.45, metalness: 0.4 }),
    kioskBodies,
    true
  )
  addInstancedPropBatch(root, BOX_GEO, kioskScreenMat, kioskScreens)
}

function createAirportUpgrade (world, state) {
  const root = new THREE.Group()
  root.name = 'V11_AIRPORT_ATC_AND_LIGHTS'
  world.city.add(root)

  const concrete = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72, metalness: 0.12 })
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x243442, roughness: 0.4, metalness: 0.65 })
  const glass = new THREE.MeshStandardMaterial({
    color: 0x5fb3d1,
    emissive: 0xffe49e,
    emissiveIntensity: 0.15,
    roughness: 0.15,
    metalness: 0.6
  })
  state.windowMaterials.push(glass)

  // 1. ATC Control Tower at (492, -120), safely outside all AIRFIELD_ZONES
  const atc = new THREE.Group()
  atc.position.set(492, 0, -120)
  root.add(atc)
  addMesh(atc, CYL_GEO, darkSteel, 0, 3.0, 0, 8.6, 6.0, 8.6, true)
  addMesh(atc, CYL_GEO, concrete, 0, 19.0, 0, 5.4, 28.0, 5.4, true)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    addMesh(atc, BOX_GEO, darkSteel, Math.cos(a) * 2.6, 19.0, Math.sin(a) * 2.6, 0.8, 27.5, 0.8)
  }
  addMesh(atc, CYL_GEO, darkSteel, 0, 34.0, 0, 9.6, 2.2, 9.6, true)
  addMesh(atc, CYL_GEO, glass, 0, 37.5, 0, 11.4, 4.8, 11.4, true)
  addMesh(atc, CYL_GEO, darkSteel, 0, 40.3, 0, 13.0, 1.0, 13.0, true)
  addMesh(atc, CYL_GEO, concrete, 0, 42.0, 0, 4.2, 2.4, 4.2)

  const radarPivot = new THREE.Group()
  radarPivot.position.set(0, 44.2, 0)
  atc.add(radarPivot)
  addMesh(radarPivot, BOX_GEO, 0xf8fafc, 0, 0, 0, 5.2, 0.7, 0.45)
  addMesh(radarPivot, CYL_GEO, darkSteel, 0, -0.7, 0, 0.45, 1.4, 0.45)
  state.radars.push(radarPivot)

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38ff85, toneMapped: false })
  const atcBeacon = addMesh(atc, SPHERE_GEO, beaconMat, 0, 45.6, 0, 0.9, 0.9, 0.9)
  state.beacons.push({ mesh: atcBeacon, mat: beaconMat, phase: 0.4, altColor: 0xffffff, baseColor: 0x38ff85 })
  world.addObstacle(492, -120, 9, 9, 0.2, 46)

  // 2. Modern Glass Terminal Upgrade & Apron Floodlight Masts at (488, -198)
  addMesh(root, BOX_GEO, glass, 474.7, 5.6, -198, 0.35, 8.6, 108)
  addMesh(root, BOX_GEO, darkSteel, 488, 12.6, -198, 36, 1.0, 124, true)
  addMesh(root, BOX_GEO, 0x94a3b8, 477, 13.4, -198, 24, 0.45, 116)

  const airportSignTex = createSignTexture(
    'MANDALAY INTERNATIONAL AIRPORT',
    'TERMINAL 1  •  RUNWAY 18/36  •  V10 FLEET',
    '#ffd166',
    '#102a3d',
    '#1b4663'
  )
  const airportSignMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: airportSignTex,
    emissive: 0xffffff,
    emissiveMap: airportSignTex,
    emissiveIntensity: 0.35,
    roughness: 0.3
  })
  state.billboardMaterials.push(airportSignMat)
  const signMesh = addMesh(root, BOX_GEO, airportSignMat, 473.8, 13.9, -198, 0.22, 3.6, 26)
  signMesh.rotation.y = 0

  const floodPoleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.65 })
  const floodLampMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe4a0,
    emissiveIntensity: 0.4,
    roughness: 0.2
  })
  state.neonMaterials.push(floodLampMat)
  const floodPoles = []
  const floodHeads = []
  for (let z = -255; z <= -140; z += 23) {
    floodPoles.push([466, 8.2, z, 0.34, 16.4, 0.34])
    floodHeads.push([465.2, 16.4, z, 2.2, 0.55, 1.4])
  }
  addInstancedPropBatch(root, CYL_GEO, floodPoleMat, floodPoles, true)
  addInstancedPropBatch(root, BOX_GEO, floodLampMat, floodHeads)

  // 3. Instanced Runway Edge, Green Threshold & Approach Lights (zero collision boxes)
  const edgeLights = []
  for (let z = -568; z <= 172; z += 20) {
    edgeLights.push([402 - 24.8, 0.28, z, 0.65, 0.22, 0.65])
    edgeLights.push([402 + 24.8, 0.28, z, 0.65, 0.22, 0.65])
  }
  const greenBars = []
  for (const z of [-576, 180]) {
    for (let x = 402 - 20; x <= 402 + 20; x += 4) {
      greenBars.push([x, 0.27, z, 1.1, 0.16, 0.7])
    }
  }
  const approachLights = []
  for (const z of [-596, -610, -624, -638, 198, 212, 226, 240]) {
    for (const dx of [-3, 0, 3]) {
      approachLights.push([402 + dx, 0.26, z, 0.75, 0.16, 1.2])
    }
  }

  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd166,
    emissiveIntensity: 0.45,
    roughness: 0.25
  })
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x5effa1,
    emissive: 0x22ff7a,
    emissiveIntensity: 0.55,
    roughness: 0.25
  })
  const appMat = new THREE.MeshStandardMaterial({
    color: 0xff7b54,
    emissive: 0xff5436,
    emissiveIntensity: 0.5,
    roughness: 0.25
  })
  state.neonMaterials.push(edgeMat, greenMat, appMat)

  addInstancedPropBatch(root, BOX_GEO, edgeMat, edgeLights)
  addInstancedPropBatch(root, BOX_GEO, greenMat, greenBars)
  addInstancedPropBatch(root, BOX_GEO, appMat, approachLights)
}

function createMountainsPlainsAndRiver (world, state) {
  const root = new THREE.Group()
  root.name = 'V11_MOUNTAINS_PLAINS_AND_RIVER'
  world.city.add(root)

  const rng = seeded(0x991142)
  const hasShanYoma = Boolean(world.constructor?.prototype?.__shanYomaInstalled || world.enforceMountainGuardrails)
  const inShanZone = (x, z) => hasShanYoma && x >= 930 && z >= -1050 && z <= 750

  // 1. Multi-Ridged Sculpted Shan Mountain Range along northern and eastern horizon
  //    (Replaced by continuous procedural terrain & ridges when Shan Yoma expansion is installed)
  if (!hasShanYoma) {
    const ridgeColors = [0x355e4c, 0x44705c, 0x527f6a, 0x638f7c]
    const ridgeMats = ridgeColors.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.94, metalness: 0.02 }))
    const capMat = new THREE.MeshStandardMaterial({ color: 0x7ea092, roughness: 0.9 })

    const placePeak = (x, z, r, h, matIdx) => {
      const yaw = rng() * Math.PI
      const matA = ridgeMats[matIdx % ridgeMats.length]
      const matB = ridgeMats[(matIdx + 1) % ridgeMats.length]
      const matC = ridgeMats[(matIdx + 2) % ridgeMats.length]

      const peak = addMesh(root, MTN_CONE_GEO, matA, x, h / 2 - 1.5, z, r * 2.1, h, r * 1.9, false)
      peak.rotation.y = yaw
      if (h > 92) {
        const cap = addMesh(root, MTN_CONE_GEO, capMat, x, h * 0.78 - 1.5, z, r * 0.72, h * 0.44, r * 0.68, false)
        cap.rotation.y = yaw
      }

      // Two offset flanking ridge shoulders for natural silhouette
      for (const side of [-1, 1]) {
        const sx = x + side * r * (0.34 + rng() * 0.14)
        const sz = z + (rng() - 0.5) * r * 0.45
        const sh = h * (0.58 + rng() * 0.18)
        const sr = r * (1.45 + rng() * 0.3)
        const shoulder = addMesh(root, MTN_CONE_GEO, side < 0 ? matB : matC, sx, sh / 2 - 1.5, sz, sr, sh, sr * 0.92, false)
        shoulder.rotation.y = yaw + side * 0.7
      }

      // Lower forested foothill base apron
      const baseH = h * 0.34
      const baseR = r * 2.45
      const apron = addMesh(root, MTN_CONE_GEO, matC, x + (rng() - 0.5) * 14, baseH / 2 - 1.5, z + 18, baseR, baseH, baseR * 0.95, false)
      apron.rotation.y = yaw * 0.5
    }

    for (let x = -840; x <= 1180; x += 155) {
      const px = x + (rng() - 0.5) * 35
      const z = px > -120 && px < 520 ? -1395 - rng() * 30 : -1275 - rng() * 35
      const r = 92 + rng() * 48
      const h = 72 + rng() * 78
      placePeak(px, z, r, h, Math.floor(rng() * 4))
    }
    for (let z = -1140; z <= 960; z += 170) {
      const x = 1235 + rng() * 30
      const r = 78 + rng() * 36
      const h = 64 + rng() * 64
      placePeak(x, z + (rng() - 0.5) * 40, r, h, Math.floor(rng() * 4))
    }
  }

  // 2. Plains Details: Wind Turbines, Tropical Palms, Farm Barns & Golden Wayside Stupas
  const turbineMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.25 })
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
  const turbineCoords = [
    [1040, -960], [1145, -720], [1045, -450], [1155, -180], [1055, 110],
    [1150, 420], [1045, 730], [-420, 1135], [520, 1140], [820, 1140]
  ]
  for (let i = 0; i < turbineCoords.length; i++) {
    const [tx, tz] = turbineCoords[i]
    if (inShanZone(tx, tz)) continue
    const tg = new THREE.Group()
    tg.position.set(tx, 0, tz)
    root.add(tg)
    addMesh(tg, CYL_GEO, turbineMat, 0, 16.5, 0, 1.35, 33, 1.35, true)
    addMesh(tg, BOX_GEO, turbineMat, 0, 33.2, 0.4, 2.0, 2.0, 4.2, true)
    const hub = new THREE.Group()
    hub.position.set(0, 33.2, 2.6)
    tg.add(hub)
    addMesh(hub, SPHERE_GEO, turbineMat, 0, 0, 0.4, 1.5, 1.5, 1.8)
    for (let b = 0; b < 3; b++) {
      const arm = new THREE.Group()
      arm.rotation.z = (b * Math.PI * 2) / 3
      addMesh(arm, BOX_GEO, bladeMat, 0, 6.2, 0, 0.72, 12.2, 0.18, true)
      hub.add(arm)
    }
    state.turbines.push({ hub, phase: i * 0.9 })
  }

  // Instanced tropical palm trees on riverbank & countryside plains
  const palmTrunks = []
  const palmCrowns = []
  const addPalm = (px, pz, s = 1) => {
    palmTrunks.push([px, 3.2 * s, pz, 0.42 * s, 6.4 * s, 0.42 * s, rng() * Math.PI])
    for (let a = 0; a < 3; a++) {
      palmCrowns.push([px, 6.3 * s, pz, 3.6 * s, 0.32 * s, 0.9 * s, (a * Math.PI) / 3])
    }
  }
  for (let z = -760; z <= 820; z += 56) {
    if (Math.abs(z + 180) < 35 || Math.abs(z - 15) < 25) continue
    addPalm(-893 + (rng() - 0.5) * 3, z, 0.95 + rng() * 0.35)
  }
  for (let x = 975; x <= 1200; x += 95) {
    for (let z = -980; z <= 880; z += 130) {
      const px = x + (rng() - 0.5) * 18
      const pz = z + (rng() - 0.5) * 18
      if (inShanZone(px, pz)) continue
      addPalm(px, pz, 1.0 + rng() * 0.3)
    }
  }
  for (let x = -720; x <= 860; x += 140) {
    if (Math.abs(x - 185) < 85) continue
    addPalm(x, 1026 + (rng() - 0.5) * 8, 1.05)
  }
  addInstancedPropBatch(root, CYL_GEO, new THREE.MeshStandardMaterial({ color: 0x7c5a3c, roughness: 0.88 }), palmTrunks, true)
  addInstancedPropBatch(root, BOX_GEO, new THREE.MeshStandardMaterial({ color: 0x4c8a47, roughness: 0.76 }), palmCrowns, true)

  // Wooden farm barns & golden wayside country stupas across plains
  const barnWall = new THREE.MeshStandardMaterial({ color: 0xa14234, roughness: 0.78 })
  const barnRoof = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.72 })
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b753,
    emissive: 0xffb703,
    emissiveIntensity: 0.18,
    roughness: 0.35,
    metalness: 0.35
  })
  state.neonMaterials.push(goldMat)
  for (const [bx, bz] of [[975, -640], [975, -180], [975, 290], [975, 720], [-360, 1042], [440, 1042]]) {
    if (inShanZone(bx, bz)) continue
    addMesh(root, BOX_GEO, barnWall, bx, 2.4, bz, 11, 4.8, 8, true)
    addMesh(root, CONE_GEO, barnRoof, bx, 6.2, bz, 13.5, 3.0, 10.5, true)
  }
  for (const [sx, sz] of [[1075, -360], [1075, 480], [-140, 1125], [640, 1125]]) {
    if (inShanZone(sx, sz)) continue
    addMesh(root, BOX_GEO, 0xe7dcc3, sx, 0.8, sz, 11, 1.6, 11)
    addMesh(root, CYL_GEO, goldMat, sx, 4.2, sz, 5.2, 5.4, 5.2, true)
    addMesh(root, CONE_GEO, goldMat, sx, 9.2, sz, 3.6, 5.0, 3.6, true)
  }

  // 3. Irrawaddy River: Two Walkable Multi-Arch Steel Truss Bridges (z=-180 Main & z=-740 North) + Waterfront Port
  const bridgeSteel = new THREE.MeshStandardMaterial({ color: 0xb03a32, roughness: 0.45, metalness: 0.45 })
  const bridgeDeckMat = new THREE.MeshStandardMaterial({ color: 0x3b4754, roughness: 0.82 })
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.75 })
  const bridgeLampMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a3,
    emissive: 0xffb830,
    emissiveIntensity: 0.55,
    roughness: 0.25
  })
  state.neonMaterials.push(bridgeLampMat)

  const buildSteelArchBridge = bridgeZ => {
    // Walkable steel/asphalt main deck (y=4.2, top y=4.6) connecting cleanly to east & west ground ramps
    addMesh(root, BOX_GEO, bridgeDeckMat, RIVER.centerX, 4.2, bridgeZ, 112, 0.8, 15.2, true)
    addMesh(root, BOX_GEO, bridgeSteel, RIVER.centerX, 5.1, bridgeZ - 7.35, 112, 1.0, 0.4)
    addMesh(root, BOX_GEO, bridgeSteel, RIVER.centerX, 5.1, bridgeZ + 7.35, 112, 1.0, 0.4)

    const rampSlope = Math.atan2(4.2, 36)
    const eastRamp = addMesh(root, BOX_GEO, bridgeDeckMat, -880, 2.1, bridgeZ, 38, 0.8, 15.2, true)
    eastRamp.rotation.z = -rampSlope
    const westRamp = addMesh(root, BOX_GEO, bridgeDeckMat, -1028, 2.1, bridgeZ, 38, 0.8, 15.2, true)
    westRamp.rotation.z = rampSlope

    // Five stone river piers (no obstacle boxes on ramps/deck so players walk across smoothly)
    for (const tx of [-1010, -982, -954, -926, -898]) {
      addMesh(root, BOX_GEO, 0x94a3b8, tx, 2.2, bridgeZ, 3.6, 5.2, 14.0, true)
    }

    // Four curved steel through-truss arch spans with hangers & top bracing struts
    const archSpans = [
      [-1010, -982, 7.5],
      [-982, -954, 9.2],
      [-954, -926, 9.2],
      [-926, -898, 7.5]
    ]
    for (const [x0, x1, archH] of archSpans) {
      const spanLen = x1 - x0
      const segs = 6
      for (let s = 0; s < segs; s++) {
        const tA = s / segs
        const tB = (s + 1) / segs
        const ax = x0 + spanLen * tA
        const bx = x0 + spanLen * tB
        const ay = 4.6 + Math.sin(tA * Math.PI) * archH
        const by = 4.6 + Math.sin(tB * Math.PI) * archH
        const segLen = Math.hypot(bx - ax, by - ay)
        for (const tz of [bridgeZ - 7.35, bridgeZ + 7.35]) {
          const beam = addMesh(root, BOX_GEO, bridgeSteel, (ax + bx) / 2, (ay + by) / 2, tz, segLen + 0.3, 0.58, 0.55)
          beam.rotation.z = Math.atan2(by - ay, bx - ax)
          if (s > 0) {
            addMesh(root, BOX_GEO, cableMat, ax, (4.6 + ay) / 2, tz, 0.22, ay - 4.6, 0.22)
          }
        }
        if (s > 0 && s < segs) {
          addMesh(root, BOX_GEO, bridgeSteel, ax, ay, bridgeZ, 0.4, 0.4, 15.0)
        }
      }
      addMesh(root, BOX_GEO, bridgeSteel, (x0 + x1) / 2, 4.6 + archH, bridgeZ, 0.5, 0.45, 15.2)
    }

    for (let bx = -1006; bx <= -902; bx += 18) {
      addMesh(root, SPHERE_GEO, bridgeLampMat, bx, 5.8, bridgeZ - 7.35, 0.55, 0.55, 0.55)
      addMesh(root, SPHERE_GEO, bridgeLampMat, bx, 5.8, bridgeZ + 7.35, 0.55, 0.55, 0.55)
    }
  }

  buildSteelArchBridge(-180)
  buildSteelArchBridge(-740)

  // Riverside promenade balustrade, lamps, port containers & shimmering water strips
  const wallPosts = []
  const riverLamps = []
  for (let z = -480; z <= 520; z += 16) {
    wallPosts.push([-898.5, 0.65, z, 0.6, 1.1, 15.4])
    if (z % 48 === 0) riverLamps.push([-897.8, 3.6, z, 0.65, 0.65, 0.65])
  }
  addInstancedPropBatch(root, BOX_GEO, new THREE.MeshStandardMaterial({ color: 0xd6cab3, roughness: 0.85 }), wallPosts)
  addInstancedPropBatch(root, SPHERE_GEO, bridgeLampMat, riverLamps)

  // Port crane & container stack near cargo mooring (-886, 15)
  const portCrane = new THREE.Group()
  portCrane.position.set(-886, 0, 15)
  root.add(portCrane)
  addMesh(portCrane, BOX_GEO, 0xd97706, 0, 9, 0, 2.2, 18, 2.2, true)
  addMesh(portCrane, BOX_GEO, 0xf59e0b, -6, 18.2, 0, 18, 1.4, 1.6, true)
  world.addObstacle(-886, 15, 3.5, 3.5, 0.1, 19)
  const containerColors = [0xb91c1c, 0x1d4ed8, 0x047857, 0xd97706]
  for (let i = 0; i < 4; i++) {
    addMesh(root, BOX_GEO, containerColors[i], -883, 1.3 + (i % 2) * 2.6, 32 + Math.floor(i / 2) * 9, 3.6, 2.6, 7.6, true)
  }

  // Shimmering animated water reflection ribbons on Irrawaddy River
  const shimmerMat = new THREE.MeshBasicMaterial({
    color: 0xffd78c,
    transparent: true,
    opacity: 0.32,
    depthWrite: false
  })
  for (let z = -1100; z <= 1100; z += 95) {
    const strip = addMesh(root, BOX_GEO, shimmerMat, RIVER.centerX + (rng() - 0.5) * 44, -0.02, z, 3.8, 0.02, 28)
    state.waterShimmer.push({ mesh: strip, baseX: strip.position.x, baseZ: z, phase: rng() * 6.28 })
  }
}

function createMandalayHillOverlook (world, state) {
  // Remove legacy V5 lime-green cone hill near PALACE + (312, -298) = (294, -1066)
  for (const child of [...world.city.children]) {
    if (
      child.isGroup &&
      Math.hypot(child.position.x - (PALACE.x + 312), child.position.z - (PALACE.z - 298)) < 4
    ) {
      world.city.remove(child)
    }
  }

  const root = new THREE.Group()
  root.name = 'V11_MANDALAY_HILL_OVERLOOK'
  world.city.add(root)

  buildMandalayHillComplex(world, root, state)

  const creamStone = new THREE.MeshStandardMaterial({ color: 0xede2cf, roughness: 0.82, side: THREE.DoubleSide })
  const wallRed = new THREE.MeshStandardMaterial({ color: 0xb03e32, roughness: 0.78, side: THREE.DoubleSide })
  const roofGold = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    emissive: 0xffb703,
    emissiveIntensity: 0.24,
    roughness: 0.28,
    metalness: 0.52
  })
  state.neonMaterials.push(roofGold)

  // 8. Downtown Grand Avenue Vista Overpass Balcony (South vista untouched)
  const { x: dx, z: dz, y: dy, w: dw, d: dd } = DOWNTOWN_VISTA_DECK
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 })
  const glassRailMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.55,
    roughness: 0.15,
    metalness: 0.5
  })
  addMesh(root, BOX_GEO, 0x64748b, dx, dy - 0.4, dz, dw, 0.8, dd, true)
  addMesh(root, BOX_GEO, steelMat, dx - 9.5, (dy - 0.8) / 2, dz, 1.4, dy - 0.8, 3.2, true)
  addMesh(root, BOX_GEO, steelMat, dx + 9.5, (dy - 0.8) / 2, dz, 1.4, dy - 0.8, 3.2, true)
  addMesh(root, BOX_GEO, glassRailMat, dx, dy + 0.55, dz + dd / 2 - 0.25, dw, 1.1, 0.25)
  addMesh(root, BOX_GEO, glassRailMat, dx, dy + 0.55, dz - dd / 2 + 0.25, dw, 1.1, 0.25)
  addMesh(root, BOX_GEO, roofGold, dx, dy + 1.12, dz + dd / 2 - 0.25, dw, 0.14, 0.34)
  addMesh(root, BOX_GEO, roofGold, dx, dy + 1.12, dz - dd / 2 + 0.25, dw, 0.14, 0.34)

  const treeTrunks = []
  const greenCrowns = []
  const rng = seeded(0x360001)

  // Dense lush green canopy inside Royal Palace inner garden (clear of halls and roads)
  for (let px = PALACE.x - 135; px <= PALACE.x + 135; px += 22) {
    for (let pz = PALACE.z - 135; pz <= PALACE.z + 135; pz += 22) {
      if (Math.abs(px - PALACE.x) < 28 || Math.abs(pz - PALACE.z) < 24) continue
      if (Math.hypot(px - (PALACE.x + 98), pz - (PALACE.z + 99)) < 22) continue
      const jx = px + (rng() - 0.5) * 9
      const jz = pz + (rng() - 0.5) * 9
      if (world.obstacles?.some(o => jx > o.minX - 4 && jx < o.maxX + 4 && jz > o.minZ - 4 && jz < o.maxZ + 4)) continue
      const s = 0.8 + rng() * 0.5
      treeTrunks.push([jx, 2.0 * s, jz, 0.45 * s, 4.0 * s, 0.45 * s])
      greenCrowns.push([jx, 5.0 * s, jz, 4.2 * s, 3.6 * s, 4.2 * s])
    }
  }
  addInstancedPropBatch(root, CYL_GEO, new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.9 }), treeTrunks)
  addInstancedPropBatch(root, SPHERE_GEO, new THREE.MeshStandardMaterial({ color: 0x4b873f, roughness: 0.86 }), greenCrowns, true)

  // Glowing golden sunset orb + atmospheric halo on western horizon
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd275, transparent: true, opacity: 0.92, fog: false })
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xff9b42, transparent: true, opacity: 0.32, fog: false })
  const sunOrb = addMesh(root, SPHERE_GEO, sunMat, -1240, 128, -450, 68, 68, 68)
  const sunHalo = addMesh(root, SPHERE_GEO, haloMat, -1245, 128, -450, 140, 140, 140)
  state.sunsetOrb = { sunOrb, sunHalo, sunMat, haloMat }
}

function createOuterDistrictNeighborhoods (world, state) {
  const root = new THREE.Group()
  root.name = 'V11_OUTER_DISTRICT_NEIGHBORHOODS'
  world.city.add(root)

  const rng = seeded(0x883321)
  const wallCreams = []
  const wallEarths = []
  const wallSlates = []
  const roofTerracottas = []
  const roofSlates = []
  const windowBands = []
  const stupaBases = []
  const stupaBells = []
  const stupaSpires = []
  const hoodTrunks = []
  const hoodGreens = []
  const hoodOlives = []
  const hoodPinks = []
  const hoodFlames = []

  const inHillFootprint = (x, z, pad = 6) =>
    x >= MANDALAY_HILL_CONFIG.bounds.minX - pad &&
    x <= MANDALAY_HILL_CONFIG.bounds.maxX + pad &&
    z <= MANDALAY_HILL_CONFIG.bounds.maxZ + 10 + pad

  const canPlaceCompound = (cx, cz, w, d) => {
    if (cx < -780 || cx > 860 || cz < -940 || cz > -510) return false
    if (cx <= RIVER.maxX + 18) return false
    if (inPalaceSquare(cx, cz, 22) || inAirport(cx, cz, 24)) return false
    if (inHillFootprint(cx, cz, w / 2 + 4)) return false
    if (!lotClearOfRoads(cx, cz, w, d, 11)) return false
    if (nearProtectedPoints(world, cx, cz, Math.max(w, d) * 0.5 + 4)) return false
    return boxesClear(world, cx, cz, w, d, 3.2)
  }

  const blockX = ROADS_X.slice(0, -1).map(x => x + 33)
  const blockZ = ROADS_Z.slice(0, -1).map(z => z + 33)
  const subSlots = [[-13, -12], [13, 12], [-13, 12], [13, -12]]

  for (const bx of blockX) {
    for (const bz of blockZ) {
      if (bx < -780 || bx > 860 || bz < -940 || bz > -510) continue
      if (inPalaceSquare(bx, bz, 22) || inAirport(bx, bz, 24) || inHillFootprint(bx, bz, 8)) continue

      let placedInBlock = 0
      for (const [ox, oz] of subSlots) {
        if (placedInBlock >= 2) break
        if (rng() < 0.25) continue
        const cx = bx + ox + (rng() - 0.5) * 3
        const cz = bz + oz + (rng() - 0.5) * 3
        const isStupa = rng() < 0.09
        const w = isStupa ? 9.5 : 10.5 + rng() * 4.5
        const d = isStupa ? 9.5 : 9.5 + rng() * 4.2
        if (!canPlaceCompound(cx, cz, w, d)) continue

        if (isStupa) {
          stupaBases.push([cx, 1.0, cz, 9.0, 2.0, 9.0, 0])
          stupaBases.push([cx, 2.6, cz, 6.2, 1.2, 6.2, 0])
          stupaBells.push([cx, 5.2, cz, 4.4, 4.2, 4.4, 0])
          stupaSpires.push([cx, 9.6, cz, 2.8, 4.8, 2.8, 0])
          world.addObstacle(cx, cz, 9.2, 9.2, 0.2, 12)
        } else {
          const storeys = rng() < 0.35 ? 3 : rng() < 0.65 ? 2 : 1
          const h = storeys * 3.4 + 0.8
          const wallRoll = rng()
          const targetWalls = wallRoll < 0.45 ? wallCreams : wallRoll < 0.78 ? wallEarths : wallSlates
          targetWalls.push([cx, h / 2, cz, w, h, d, 0])
          const roofH = 2.2 + rng() * 1.1
          const targetRoofs = rng() < 0.65 ? roofTerracottas : roofSlates
          targetRoofs.push([cx, h + roofH / 2 - 0.1, cz, Math.max(w, d) * 1.14, roofH, Math.min(w, d) * 1.14, Math.PI / 4])
          for (let fl = 0; fl < storeys; fl++) {
            windowBands.push([cx, 1.8 + fl * 3.2, cz, w + 0.18, 1.05, d * 0.72, 0])
            windowBands.push([cx, 1.8 + fl * 3.2, cz, w * 0.72, 1.05, d + 0.18, 0])
          }
          world.addObstacle(cx, cz, w, d, 0.2, h + roofH)
        }
        placedInBlock++
      }

      // Lush & flowering avenue trees lining outer blocks strictly inside block corners (14m from road centers)
      for (const [tx, tz] of [[bx - 19, bz - 19], [bx + 19, bz + 19], [bx - 19, bz + 19], [bx + 19, bz - 19]]) {
        if (rng() < 0.32 || inHillFootprint(tx, tz, 4)) continue
        if (inPalaceSquare(tx, tz, 20) || inAirport(tx, tz, 22) || tx <= RIVER.maxX + 12) continue
        if (ROADS_X.some(rx => Math.abs(tx - rx) < 12.5) || ROADS_Z.some(rz => Math.abs(tz - rz) < 12.5)) continue
        if (!boxesClear(world, tx, tz, 3.6, 3.6, 1.4)) continue
        const s = 0.72 + rng() * 0.45
        hoodTrunks.push([tx, 1.8 * s, tz, 0.38 * s, 3.6 * s, 0.38 * s, 0])
        const cPick = rng()
        const bucket = cPick < 0.46 ? hoodGreens : cPick < 0.74 ? hoodOlives : cPick < 0.89 ? hoodPinks : hoodFlames
        bucket.push([tx, 4.1 * s, tz, 3.4 * s, 3.1 * s, 3.4 * s, 0])
      }
    }
  }

  // Flowing northern boulevard & palace perimeter tree avenue (strictly behind sidewalks, never on lanes or north of ROADS_Z[0])
  for (const rz of [-966, -900, -834]) {
    for (let tx = -780; tx <= 840; tx += 33) {
      if (tx <= RIVER.maxX + 16 || inAirport(tx, rz, 18) || inHillFootprint(tx, rz, 6)) continue
      if (inPalaceSquare(tx, rz, 18)) continue
      if (ROADS_X.some(rx => Math.abs(tx - rx) < 14)) continue
      for (const side of [-1, 1]) {
        const tz = rz + side * 12.2
        if (tz < -954) continue
        if (inHillFootprint(tx, tz, 4) || inPalaceSquare(tx, tz, 18)) continue
        if (ROADS_Z.some(z2 => Math.abs(tz - z2) < 11.8)) continue
        if (!boxesClear(world, tx, tz, 3.2, 3.2, 1.0)) continue
        const s = 0.70 + rng() * 0.35
        hoodTrunks.push([tx, 1.65 * s, tz, 0.34 * s, 3.3 * s, 0.34 * s, 0])
        const cPick = rng()
        const bucket = cPick < 0.5 ? hoodGreens : cPick < 0.76 ? hoodOlives : cPick < 0.9 ? hoodPinks : hoodFlames
        bucket.push([tx, 3.9 * s, tz, 3.4 * s, 3.0 * s, 3.4 * s, 0])
      }
    }
  }

  const hipRoofGeo = new THREE.ConeGeometry(0.707, 1, 4)
  addInstancedPropBatch(root, BOX_GEO, new THREE.MeshStandardMaterial({ color: 0xf3ebd8, roughness: 0.82 }), wallCreams, true)
  addInstancedPropBatch(root, BOX_GEO, new THREE.MeshStandardMaterial({ color: 0xe2b99b, roughness: 0.82 }), wallEarths, true)
  addInstancedPropBatch(root, BOX_GEO, new THREE.MeshStandardMaterial({ color: 0xd5dfe2, roughness: 0.82 }), wallSlates, true)
  addInstancedPropBatch(root, hipRoofGeo, new THREE.MeshStandardMaterial({ color: 0xb64b3b, roughness: 0.76 }), roofTerracottas, true)
  addInstancedPropBatch(root, hipRoofGeo, new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.72 }), roofSlates, true)
  addInstancedPropBatch(root, BOX_GEO, new THREE.MeshStandardMaterial({ color: 0x466b7d, roughness: 0.3, metalness: 0.2 }), windowBands)

  const stupaGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    emissive: 0xffb703,
    emissiveIntensity: 0.18,
    roughness: 0.3,
    metalness: 0.5
  })
  state.neonMaterials.push(stupaGoldMat)
  addInstancedPropBatch(root, BOX_GEO, new THREE.MeshStandardMaterial({ color: 0xede2cf, roughness: 0.84 }), stupaBases, true)
  addInstancedPropBatch(root, CYL_GEO, stupaGoldMat, stupaBells, true)
  addInstancedPropBatch(root, CONE_GEO, stupaGoldMat, stupaSpires, true)

  addInstancedPropBatch(root, CYL_GEO, new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.9 }), hoodTrunks)
  addInstancedPropBatch(root, SPHERE_GEO, new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.86 }), hoodGreens, true)
  addInstancedPropBatch(root, SPHERE_GEO, new THREE.MeshStandardMaterial({ color: 0x6b9e43, roughness: 0.84 }), hoodOlives, true)
  addInstancedPropBatch(root, SPHERE_GEO, new THREE.MeshStandardMaterial({ color: 0xe87996, roughness: 0.78 }), hoodPinks, true)
  addInstancedPropBatch(root, SPHERE_GEO, new THREE.MeshStandardMaterial({ color: 0xd9481e, roughness: 0.78 }), hoodFlames, true)
}

export function installV11GtaCity (World, opts = {}) {
  if (World.prototype.__v11GtaCityInstalled) return
  World.prototype.__v11GtaCityInstalled = true

  const originalOuter = World.prototype.makeOuterDistricts
  const originalPalace = World.prototype.makePalace
  const originalClock = World.prototype.setTimeOfDay
  const originalWeather = World.prototype.setWeather
  const originalUpdate = World.prototype.update
  const originalGround = World.prototype.groundHeightAt

  World.prototype.makePalace = function (...args) {
    const out = originalPalace.apply(this, args)
    for (const child of [...this.city.children]) {
      if (
        child.isGroup &&
        Math.hypot(child.position.x - (PALACE.x + 312), child.position.z - (PALACE.z - 298)) < 4
      ) {
        this.city.remove(child)
      }
    }
    return out
  }

  const originalGuardrails = World.prototype.enforceMountainGuardrails
  World.prototype.enforceMountainGuardrails = function (x, z, prevX, prevZ, radius = 1.6, refY = null) {
    const hill = enforceMandalayHillGuardrails(x, z, prevX, prevZ, radius, refY)
    if (hill.blocked) return hill
    if (typeof originalGuardrails === 'function') {
      return originalGuardrails.call(this, x, z, prevX, prevZ, radius, refY)
    }
    return hill
  }

  World.prototype.groundHeightAt = function (x, z, currentY = 0) {
    const hillY = hillHeightAt(x, z, currentY)
    if (hillY !== null) {
      return hillY
    }
    if (
      Math.abs(x - DOWNTOWN_VISTA_DECK.x) <= DOWNTOWN_VISTA_DECK.w / 2 &&
      Math.abs(z - DOWNTOWN_VISTA_DECK.z) <= DOWNTOWN_VISTA_DECK.d / 2 &&
      currentY >= DOWNTOWN_VISTA_DECK.y - 3
    ) {
      return DOWNTOWN_VISTA_DECK.y
    }
    if (Math.abs(z + 180) <= 7.6 || Math.abs(z + 740) <= 7.6) {
      if (x >= -1010 && x <= -898) return 4.6
      if (x > -898 && x <= -862) return Math.max(0, ((-862 - x) / 36) * 4.6)
      if (x >= -1046 && x < -1010) return Math.max(0, ((x + 1046) / 36) * 4.6)
    }
    return originalGround.call(this, x, z, currentY)
  }

  World.prototype.makeOuterDistricts = function (...args) {
    const out = originalOuter.apply(this, args)
    const state = {
      mobile: Boolean(opts.mobile),
      windowMaterials: [],
      neonMaterials: [],
      billboardMaterials: [],
      beacons: [],
      radars: [],
      turbines: [],
      waterShimmer: [],
      skyscraperSpots: [],
      sunsetOrb: null,
      skyscrapers: 0
    }
    this.__v11Gta = state
    state.skyscrapers = createGtaSkyscrapers(this, state)
    createNeonBillboardsAndGantries(this, state)
    createStreetPropsAndMarkings(this, state)
    createAirportUpgrade(this, state)
    createMountainsPlainsAndRiver(this, state)
    createMandalayHillOverlook(this, state)
    createOuterDistrictNeighborhoods(this, state)
    return out
  }

  World.prototype.setTimeOfDay = function (hours, nightStrength) {
    originalClock.call(this, hours, nightStrength)
    const state = this.__v11Gta
    if (state) {
      updateMandalayHillTime(state, hours, nightStrength)
      const duskOrNight = hours >= 17.5 || hours < 6.2
      const winGlow = nightStrength > 0.15 ? 0.28 + nightStrength * 0.95 : 0.05
      const neonGlow = duskOrNight ? Math.max(0.45, nightStrength) * 1.45 : nightStrength * 0.25
      const boardGlow = duskOrNight ? Math.max(0.4, nightStrength) * 0.95 : 0.16

      for (const m of state.windowMaterials) m.emissiveIntensity = winGlow
      for (const m of state.neonMaterials) m.emissiveIntensity = neonGlow
      for (const m of state.billboardMaterials) m.emissiveIntensity = boardGlow

      if (state.sunsetOrb) {
        const isSunset = (hours >= 16.0 && hours <= 19.5) || (hours >= 5.2 && hours <= 7.3)
        state.sunsetOrb.sunOrb.visible = isSunset
        state.sunsetOrb.sunHalo.visible = isSunset
        if (isSunset) {
          const sunY = hours > 12
            ? 195 - ((hours - 16) / 3.5) * 145
            : 50 + ((hours - 5.2) / 2.1) * 120
          state.sunsetOrb.sunOrb.position.y = sunY
          state.sunsetOrb.sunHalo.position.y = sunY
        }
      }
    }
    const batchGlass = this.__v80?.batch?.glassMaterials
    if (batchGlass) {
      const intensity = nightStrength > 0.2 ? 0.35 + nightStrength * 0.75 : 0
      for (const m of batchGlass) m.emissiveIntensity = intensity
    }
  }

  World.prototype.setWeather = function (kind) {
    originalWeather.call(this, kind)
    updateMandalayHillWeather(this.__v11Gta, kind)
    const wet = kind === 'rain' || kind === 'storm'
    const batchRoads = this.__v80?.batch?.roadMaterials
    if (batchRoads) {
      for (const m of batchRoads) {
        m.roughness = wet ? 0.24 : 0.92
        m.metalness = wet ? 0.32 : 0.04
      }
    }
  }

  World.prototype.update = function (t, dt) {
    originalUpdate.call(this, t, dt)
    const gta = this.__v11Gta
    if (!gta) return
    for (const b of gta.beacons) {
      const pulse = Math.sin(t * 3.8 + b.phase) > 0.15
      b.mat.color.setHex(pulse ? (b.altColor ?? 0xff3b3b) : (b.baseColor ?? 0x451212))
      b.mesh.scale.setScalar(pulse ? 0.85 : 0.48)
    }
    for (const r of gta.radars) {
      r.rotation.y = t * 1.45
    }
    for (const tb of gta.turbines) {
      tb.hub.rotation.z = t * 1.6 + tb.phase
    }
    for (const ws of gta.waterShimmer) {
      ws.mesh.position.z = ws.baseZ + Math.sin(t * 0.65 + ws.phase) * 14
      ws.mesh.position.x = ws.baseX + Math.cos(t * 0.4 + ws.phase) * 2.5
    }
  }
}
