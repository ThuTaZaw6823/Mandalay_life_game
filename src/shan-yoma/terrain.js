import * as THREE from 'three'
import { SHAN_YOMA_CONFIG } from './config.js'
import { fbm2D, ridged2D, smoothstep, seededRng } from './noise.js'
import { sampleShanYomaSurface } from './road.js'

const BOUNDS = SHAN_YOMA_CONFIG.bounds
const SEED = SHAN_YOMA_CONFIG.seed
const H_MULT = SHAN_YOMA_CONFIG.heightMultiplier

/**
 * Uncarved natural mountain elevation field (continuous ridges, spurs, and valleys).
 */
export function rawShanYomaHeight (x, z) {
  if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) {
    return 0
  }

  const wEdge = smoothstep(BOUNDS.minX, BOUNDS.minX + 68, x)
  const nEdge = smoothstep(BOUNDS.minZ, BOUNDS.minZ + 86, z)
  const sEdge = smoothstep(BOUNDS.maxZ, BOUNDS.maxZ - 110, z)
  const edgeMask = wEdge * nEdge * sEdge
  if (edgeMask <= 0.001) return 0

  // North-to-south overall elevation trend (south foothills -> rugged north summit)
  const northClimb = smoothstep(560, -760, z)

  // Dominant continuous eastern mountain ridge (slightly curving north-south spine)
  const mainSpineX = 1236 + Math.sin(z * 0.0042) * 26 + fbm2D(x * 0.0018, z * 0.0018, 2, 2, 0.5, SEED + 3) * 24
  const distMain = Math.abs(x - mainSpineX)
  const mainRidgeProfile = Math.exp(-((distMain / 128) ** 2))
  const mainRidgeHeight = (36 + 74 * northClimb) * mainRidgeProfile

  // Summit massif peak rising immediately behind & north-east of Summit Viewpoint
  const pk = SHAN_YOMA_CONFIG.landmarks.summitPeak
  const summitDome = 126 * Math.exp(-(((x - pk.x) / 76) ** 2 + ((z - pk.z) / 86) ** 2))
  const secondaryNorthCrag = 104 * Math.exp(-(((x - 1142) / 68) ** 2 + ((z + 695) / 88) ** 2))
  const midCliffPeak = 92 * Math.exp(-(((x - 1228) / 82) ** 2 + ((z + 445) / 108) ** 2))
  const teaRidge = 64 * Math.exp(-(((x - 1218) / 86) ** 2 + ((z + 215) / 112) ** 2))
  const southFoothill = 36 * Math.exp(-(((x - 1145) / 118) ** 2 + ((z - 120) / 145) ** 2))

  // Secondary western ridge spur framing the village & cliff gorge
  const westSpur = 46 * Math.exp(-(((x - 1072) / 56) ** 2 + ((z + 148) / 78) ** 2))
  const ridgeBase = Math.max(
    mainRidgeHeight,
    summitDome,
    secondaryNorthCrag,
    midCliffPeak,
    teaRidge,
    southFoothill,
    westSpur
  )

  // Carve scenic lower valley bowl around Shan Valley Village & upper western gorge
  const vp = SHAN_YOMA_CONFIG.landmarks.village
  const villageValleyDepth = 18 * Math.exp(-(((x - vp.x) / 66) ** 2 + ((z - vp.z) / 78) ** 2))
  const gorgeCut = 26 * Math.exp(-(((x - 1018) / 58) ** 2 + ((z + 495) / 165) ** 2))

  // Multi-octave procedural ridge noise + terrain surface variation
  const rs = SHAN_YOMA_CONFIG.ridgeScale
  const ridgeVal = ridged2D(x * rs, z * rs, 4, 2.1, 0.52, SEED + 11)
  const broadFbm = fbm2D(x * 0.0045, z * 0.0045, 4, 2.05, 0.5, SEED + 29)
  const detailFbm = fbm2D(x * 0.019, z * 0.019, 3, 2.1, 0.48, SEED + 53)

  const reliefFactor = smoothstep(6, 52, ridgeBase)
  const sculpted =
    ridgeBase -
    villageValleyDepth -
    gorgeCut +
    ridgeVal * (14 + 22 * reliefFactor) +
    broadFbm * (8 + 11 * reliefFactor) +
    detailFbm * (1.8 + 4.5 * reliefFactor)

  // Slight depression near entrance road corridor z=288 so transition is ultra smooth
  const entranceBlend = Math.exp(-(((x - 958) / 36) ** 2 + ((z - 288) / 28) ** 2))
  const raw = Math.max(0, sculpted * (1 - 0.65 * entranceBlend))
  return raw * edgeMask * H_MULT
}

export function shanYomaHeightAt (x, z, refY = null) {
  const sample = sampleShanYomaSurface(x, z, refY, rawShanYomaHeight)
  return sample ? sample.height : null
}

export function shanYomaNormalAt (x, z, refY = null) {
  const eps = 1.2
  const hL = shanYomaHeightAt(x - eps, z, refY) ?? 0
  const hR = shanYomaHeightAt(x + eps, z, refY) ?? 0
  const hD = shanYomaHeightAt(x, z - eps, refY) ?? 0
  const hU = shanYomaHeightAt(x, z + eps, refY) ?? 0
  const nx = hL - hR
  const nz = hD - hU
  const ny = 2 * eps
  const len = Math.hypot(nx, ny, nz) || 1
  return { x: nx / len, y: ny / len, z: nz / len }
}

function createTerrainDetailTexture () {
  if (typeof document === 'undefined') return null
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#dadada'
  ctx.fillRect(0, 0, size, size)

  const rng = seededRng(SEED + 404)
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = 1 + rng() * 3.5
    const shade = 188 + Math.floor(rng() * 58)
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`
    ctx.fillRect(x, y, r, r)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(32, 140)
  return tex
}

export function buildShanYomaTerrainMesh (mobile = false) {
  const width = BOUNDS.maxX - BOUNDS.minX // 368
  const depth = BOUNDS.maxZ - BOUNDS.minZ // 1700
  const centerX = (BOUNDS.minX + BOUNDS.maxX) * 0.5 // 1116
  const centerZ = (BOUNDS.minZ + BOUNDS.maxZ) * 0.5 // -130
  const segs = mobile ? SHAN_YOMA_CONFIG.terrainSegmentsMobile : SHAN_YOMA_CONFIG.terrainSegmentsDesktop

  const geo = new THREE.PlaneGeometry(width, depth, segs.x, segs.z)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position

  const surfaceKind = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i) + centerX
    const vz = pos.getZ(i) + centerZ
    pos.setX(i, vx)
    pos.setZ(i, vz)

    const sample = sampleShanYomaSurface(vx, vz, null, rawShanYomaHeight)
    let vy = sample ? sample.height : 0
    if (sample && (sample.surface === 'asphalt' || sample.surface === 'plaza')) {
      vy -= 0.16
      surfaceKind[i] = 1
    } else if (sample && sample.surface === 'dirt') {
      vy -= 0.1
      surfaceKind[i] = 2
    }

    // Tuck western & north/south border skirts cleanly below lowland y=0
    const nearEntrance = Math.abs(vz - 288) <= 9.5 && vx <= 944
    if (!nearEntrance && (vx <= BOUNDS.minX + 3.5 || vz <= BOUNDS.minZ + 6 || vz >= BOUNDS.maxZ - 6)) {
      vy = Math.min(vy, -0.24)
    }
    pos.setY(i, vy)
  }

  geo.computeVertexNormals()
  const norm = geo.attributes.normal
  const colors = new Float32Array(pos.count * 3)
  const tmpCol = new THREE.Color()

  const colDeepGreen = new THREE.Color(0x3a6431)
  const colLushGreen = new THREE.Color(0x4f7d3d)
  const colSunOlive = new THREE.Color(0x758c44)
  const colWarmSoil = new THREE.Color(0x7f6b4e)
  const colRockGray = new THREE.Color(0x797268)
  const colRockDark = new THREE.Color(0x5d5850)
  const colRockLight = new THREE.Color(0x989184)
  const colSummitTurf = new THREE.Color(0x838d4c)

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i)
    const vy = pos.getY(i)
    const vz = pos.getZ(i)
    const slope = norm.getY(i) // 1 = flat, <0.85 = steep
    const micro = fbm2D(vx * 0.042, vz * 0.042, 3, 2, 0.5, SEED + 77)

    if (surfaceKind[i] === 1) {
      // Gravel / cut rock embankment beneath roadbed
      tmpCol.copy(colRockDark)
    } else if (surfaceKind[i] === 2) {
      tmpCol.copy(colWarmSoil)
    } else {
      const rockBySlope = smoothstep(0.89, 0.69, slope)
      const rockByElev = smoothstep(66, 108, vy) * 0.58
      const rockMix = Math.min(1, Math.max(rockBySlope, rockByElev + micro * 0.22))

      if (vy < 38) {
        tmpCol.copy(colDeepGreen).lerp(colLushGreen, smoothstep(4, 34, vy) * 0.7 + micro * 0.3)
        if (slope < 0.90) tmpCol.lerp(colWarmSoil, smoothstep(0.90, 0.78, slope) * 0.55)
      } else if (vy < 78) {
        tmpCol.copy(colLushGreen).lerp(colSunOlive, smoothstep(38, 72, vy) * 0.65 + micro * 0.25)
        tmpCol.lerp(colWarmSoil, Math.max(0, 0.25 + micro * 0.35))
      } else {
        tmpCol.copy(colSunOlive).lerp(colSummitTurf, smoothstep(78, 114, vy) * 0.7)
      }

      if (rockMix > 0.05) {
        const rockShade = new THREE.Color().copy(colRockGray).lerp(
          micro > 0 ? colRockLight : colRockDark,
          Math.min(1, Math.abs(micro) * 1.4)
        )
        tmpCol.lerp(rockShade, rockMix)
      }
    }

    colors[i * 3] = tmpCol.r
    colors[i * 3 + 1] = tmpCol.g
    colors[i * 3 + 2] = tmpCol.b
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const detailMap = createTerrainDetailTexture()
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detailMap,
    roughness: 0.94,
    metalness: 0.02
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'SHAN_YOMA_PLAYABLE_TERRAIN'
  mesh.receiveShadow = true
  mesh.castShadow = false
  return mesh
}

function buildHorizonRidgeRibbon ({
  xMin,
  xMax,
  zMin,
  zMax,
  segX,
  segZ,
  baseHeight,
  peakHeight,
  seedOffset,
  colorHex,
  ridgeColHex,
  fadeWest = false,
  fadeSouth = false
}) {
  const width = xMax - xMin
  const depth = zMax - zMin
  const cx = (xMin + xMax) * 0.5
  const cz = (zMin + zMax) * 0.5
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const baseCol = new THREE.Color(colorHex)
  const crestCol = new THREE.Color(ridgeColHex)
  const tmp = new THREE.Color()

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i) + cx
    const vz = pos.getZ(i) + cz
    pos.setX(i, vx)
    pos.setZ(i, vz)

    const ridge = ridged2D(vx * 0.0017, vz * 0.0017, 4, 2.05, 0.52, SEED + seedOffset)
    const broad = fbm2D(vx * 0.0011, vz * 0.0011, 3, 2, 0.5, SEED + seedOffset + 41)
    let edge =
      smoothstep(xMin, xMin + width * 0.14, vx) *
      smoothstep(xMax, xMax - width * 0.14, vx) *
      smoothstep(zMin, zMin + depth * 0.12, vz) *
      smoothstep(zMax, zMax - depth * 0.12, vz)
    if (fadeWest) edge *= smoothstep(xMin, xMin + width * 0.25, vx)
    if (fadeSouth) edge *= smoothstep(zMax, zMax - depth * 0.22, vz)

    const h = Math.max(0, (baseHeight + (ridge * 0.72 + Math.max(0, broad) * 0.35) * (peakHeight - baseHeight)) * edge)
    pos.setY(i, h - 1.5)

    const hFrac = Math.min(1, h / Math.max(1, peakHeight))
    tmp.copy(baseCol).lerp(crestCol, hFrac * 0.85)
    colors[i * 3] = tmp.r
    colors[i * 3 + 1] = tmp.g
    colors[i * 3 + 2] = tmp.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = false
  mesh.castShadow = false
  return mesh
}

function createMistTexture () {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')
  const grad = ctx.createRadialGradient(128, 64, 8, 128, 64, 122)
  grad.addColorStop(0, 'rgba(225, 240, 248, 0.85)')
  grad.addColorStop(0.55, 'rgba(205, 226, 238, 0.38)')
  grad.addColorStop(1, 'rgba(195, 218, 232, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Builds distant continuous multi-layered Shan Yoma mountain ridges beyond the city
 * plus drifting translucent valley mist ribbons.
 */
export function buildDistantShanRanges (parent, state, mobile = false) {
  const layers = [
    // East mid-distant Shan ridge behind playable road & foothills
    {
      xMin: 1295, xMax: 1680, zMin: -1250, zMax: 1120,
      segX: mobile ? 20 : 32, segZ: mobile ? 48 : 80,
      baseHeight: 38, peakHeight: 195, seedOffset: 201,
      colorHex: 0x3b634b, ridgeColHex: 0x567f68, fadeWest: true
    },
    // Far East blue-gray hazy mountain range
    {
      xMin: 1620, xMax: 2300, zMin: -1650, zMax: 1380,
      segX: mobile ? 18 : 28, segZ: mobile ? 44 : 72,
      baseHeight: 70, peakHeight: 280, seedOffset: 317,
      colorHex: 0x5d7c87, ridgeColHex: 0x85a0b0
    },
    // Northern Shan range layer 1 (safely north of Mandalay Hill z <= -1315)
    {
      xMin: -1020, xMax: 1750, zMin: -1690, zMax: -1315,
      segX: mobile ? 48 : 80, segZ: mobile ? 16 : 24,
      baseHeight: 32, peakHeight: 185, seedOffset: 433,
      colorHex: 0x3d6652, ridgeColHex: 0x5c8570, fadeSouth: true
    },
    // Northern Shan far misty horizon layer 2
    {
      xMin: -1280, xMax: 2220, zMin: -2220, zMax: -1640,
      segX: mobile ? 44 : 72, segZ: mobile ? 14 : 22,
      baseHeight: 65, peakHeight: 270, seedOffset: 557,
      colorHex: 0x628191, ridgeColHex: 0x8ea7b8
    }
  ]

  for (const cfg of layers) {
    parent.add(buildHorizonRidgeRibbon(cfg))
  }

  // Valley mist ribbons in western Shan valley & distant mountain saddles
  const mistTex = createMistTexture()
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xe6f2f8,
    map: mistTex,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  state.mistMaterial = mistMat

  const mistSpecs = [
    [1035, 28, -95, 190, 95, 0.25],
    [1045, 36, -340, 210, 115, -0.35],
    [1030, 44, -565, 220, 120, 0.15],
    [1440, 82, -620, 340, 190, 0.4],
    [1460, 74, -180, 320, 180, -0.25],
    [1490, 68, 310, 310, 170, 0.2],
    [760, 76, -1510, 420, 160, 0.1],
    [180, 78, -1540, 440, 165, -0.15]
  ]
  const mistGeo = new THREE.PlaneGeometry(1, 1)
  for (let i = 0; i < mistSpecs.length; i++) {
    const [mx, my, mz, mw, md, rotY] = mistSpecs[i]
    const m = new THREE.Mesh(mistGeo, mistMat)
    m.position.set(mx, my, mz)
    m.scale.set(mw, md, 1)
    m.rotation.set(-Math.PI / 2, rotY, 0)
    parent.add(m)
    state.mistRibbons.push({ mesh: m, baseX: mx, baseZ: mz, phase: i * 1.15 })
  }
}
