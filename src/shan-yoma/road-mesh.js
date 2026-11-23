import * as THREE from 'three'
import { SHAN_YOMA_CONFIG } from './config.js'
import { seededRng } from './noise.js'
import {
  MAIN_ROAD_SAMPLES,
  DIRT_ROAD_SAMPLES,
  isMainRoadSideGuarded
} from './road.js'
import { rawShanYomaHeight } from './terrain.js'

const ROAD_HALF = SHAN_YOMA_CONFIG.roadHalfWidth
const DIRT_HALF = SHAN_YOMA_CONFIG.dirtRoadHalfWidth
const SEED = SHAN_YOMA_CONFIG.seed

function createAsphaltTexture () {
  if (typeof document === 'undefined') return null
  const w = 512
  const h = 256
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#333940'
  ctx.fillRect(0, 0, w, h)

  // Subtle asphalt mineral grain and tire tracks
  const rng = seededRng(SEED + 601)
  for (let i = 0; i < 6500; i++) {
    const gx = rng() * w
    const gy = rng() * h
    const v = 40 + Math.floor(rng() * 34)
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`
    ctx.fillRect(gx, gy, 2, 3)
  }

  // Soft dark tire wear bands in both lanes
  ctx.fillStyle = 'rgba(20, 24, 28, 0.24)'
  ctx.fillRect(w * 0.23, 0, w * 0.14, h)
  ctx.fillRect(w * 0.63, 0, w * 0.14, h)

  // Gravel shoulder edges
  ctx.fillStyle = '#5f5b52'
  ctx.fillRect(0, 0, w * 0.045, h)
  ctx.fillRect(w * 0.955, 0, w * 0.045, h)

  // White edge fog lines
  ctx.fillStyle = '#e7ecef'
  ctx.fillRect(w * 0.068, 0, w * 0.024, h)
  ctx.fillRect(w * 0.908, 0, w * 0.024, h)

  // Continuous double-yellow mountain highway centerlines
  ctx.fillStyle = '#eab308'
  ctx.fillRect(w * 0.478, 0, w * 0.014, h)
  ctx.fillRect(w * 0.508, 0, w * 0.014, h)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

function createDirtRoadTexture () {
  if (typeof document === 'undefined') return null
  const s = 256
  const canvas = document.createElement('canvas')
  canvas.width = s
  canvas.height = s
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#7e6145'
  ctx.fillRect(0, 0, s, s)

  ctx.fillStyle = 'rgba(145, 114, 82, 0.45)'
  ctx.fillRect(s * 0.18, 0, s * 0.2, s)
  ctx.fillRect(s * 0.62, 0, s * 0.2, s)

  const rng = seededRng(SEED + 707)
  for (let i = 0; i < 3200; i++) {
    const x = rng() * s
    const y = rng() * s
    const tone = rng() > 0.5 ? '#5b432c' : '#a18262'
    ctx.fillStyle = tone
    ctx.fillRect(x, y, 2.2, 2.8)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

function createStoneWallTexture () {
  if (typeof document === 'undefined') return null
  const s = 256
  const canvas = document.createElement('canvas')
  canvas.width = s
  canvas.height = s
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#5d574e'
  ctx.fillRect(0, 0, s, s)

  const rng = seededRng(SEED + 809)
  const rows = 8
  const rh = s / rows
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 18
    for (let x = -off; x < s; x += 36) {
      const shade = 92 + Math.floor(rng() * 34)
      ctx.fillStyle = `rgb(${shade + 4},${shade},${shade - 6})`
      ctx.fillRect(x + 2, r * rh + 2, 32, rh - 4)
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

function createChevronTexture () {
  if (typeof document === 'undefined') return null
  const w = 128
  const h = 128
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#eab308'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#18181b'
  ctx.lineWidth = 18
  ctx.beginPath()
  ctx.moveTo(40, 20)
  ctx.lineTo(86, 64)
  ctx.lineTo(40, 108)
  ctx.stroke()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function buildTexturedStrip (
  samples,
  latA,
  latB,
  yBotA,
  yTopA,
  yBotB,
  yTopB,
  material,
  uvScaleV = 0.075,
  segFilter = null
) {
  const positions = []
  const uvs = []
  const indices = []
  let vtx = 0
  const isFlat = yTopA === yBotA && yTopB === yBotB

  const pushQuad = (a, b, c, d, ua, ub, va, vb) => {
    positions.push(...a, ...b, ...c, ...d)
    uvs.push(ua, va, ub, va, ub, vb, ua, vb)
    indices.push(vtx, vtx + 1, vtx + 2, vtx, vtx + 2, vtx + 3)
    vtx += 4
  }

  for (let i = 0; i < samples.length - 1; i++) {
    if (segFilter && !segFilter(i)) continue
    const p0 = samples[i]
    const p1 = samples[i + 1]
    const bot0A = [p0.x + p0.rx * latA, p0.y + yBotA, p0.z + p0.rz * latA]
    const bot0B = [p0.x + p0.rx * latB, p0.y + yBotB, p0.z + p0.rz * latB]
    const bot1A = [p1.x + p1.rx * latA, p1.y + yBotA, p1.z + p1.rz * latA]
    const bot1B = [p1.x + p1.rx * latB, p1.y + yBotB, p1.z + p1.rz * latB]

    const v0 = p0.s * uvScaleV
    const v1 = p1.s * uvScaleV

    if (isFlat) {
      pushQuad(bot0A, bot0B, bot1B, bot1A, 0, 1, v0, v1)
    } else {
      const top0A = [p0.x + p0.rx * latA, p0.y + yTopA, p0.z + p0.rz * latA]
      const top0B = [p0.x + p0.rx * latB, p0.y + yTopB, p0.z + p0.rz * latB]
      const top1A = [p1.x + p1.rx * latA, p1.y + yTopA, p1.z + p1.rz * latA]
      const top1B = [p1.x + p1.rx * latB, p1.y + yTopB, p1.z + p1.rz * latB]
      pushQuad(top0A, top0B, top1B, top1A, 0, 1, v0, v1)
      pushQuad(bot0A, top0A, top1A, bot1A, 0, 1, v0, v1)
      pushQuad(top0B, bot0B, bot1B, top1B, 0, 1, v0, v1)
    }
  }

  if (!positions.length) return null
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, material)
  mesh.receiveShadow = true
  mesh.castShadow = !isFlat && (yTopA - yBotA > 0.25)
  return mesh
}

export function buildShanYomaRoadMeshes (parent, state) {
  const root = new THREE.Group()
  root.name = 'SHAN_YOMA_ROADS_AND_RAILS'
  parent.add(root)

  const asphaltTex = createAsphaltTexture()
  const dirtTex = createDirtRoadTexture()
  const wallTex = createStoneWallTexture()
  const chevronTex = createChevronTexture()

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide
  })
  state.roadMaterials.push(asphaltMat)

  const dirtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: dirtTex,
    roughness: 0.96,
    metalness: 0.01,
    side: THREE.DoubleSide
  })

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: wallTex,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide
  })

  const railBeamMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.48, side: THREE.DoubleSide })
  const postWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 })
  const postRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 })
  const postDarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.5 })

  // 1. Main Mountain Highway deck (+0.055 above terrainbed so wheels contact crisp surface cleanly)
  const mainDeck = buildTexturedStrip(
    MAIN_ROAD_SAMPLES,
    -ROAD_HALF,
    ROAD_HALF,
    0.055,
    0.055,
    0.055,
    0.055,
    asphaltMat,
    0.068
  )
  if (mainDeck) root.add(mainDeck)

  // Retaining stone walls along downhill & cliffside edges so zero road edges ever float
  for (const side of [-1, 1]) {
    const latA = side < 0 ? -(ROAD_HALF + 0.55) : ROAD_HALF - 0.1
    const latB = side < 0 ? -(ROAD_HALF - 0.1) : ROAD_HALF + 0.55
    const wall = buildTexturedStrip(
      MAIN_ROAD_SAMPLES,
      latA,
      latB,
      -15.0,
      0.04,
      -15.0,
      0.04,
      wallMat,
      0.12,
      i => {
        const p = MAIN_ROAD_SAMPLES[i]
        if (p.x <= 952 || p.z <= -792) return false
        const sideRawH = rawShanYomaHeight(p.x + side * p.rx * 6.8, p.z + side * p.rz * 6.8)
        return sideRawH < p.y - 0.65
      }
    )
    if (wall) root.add(wall)
  }

  // 2. Continuous steel safety guardrails & reflector posts outboard of guarded cliff sides
  for (const side of [-1, 1]) {
    const rA = side < 0 ? -(ROAD_HALF + 0.45) : ROAD_HALF + 0.30
    const rB = side < 0 ? -(ROAD_HALF + 0.30) : ROAD_HALF + 0.45
    const upperBeam = buildTexturedStrip(
      MAIN_ROAD_SAMPLES,
      rA,
      rB,
      0.56,
      0.74,
      0.56,
      0.74,
      railBeamMat,
      0.1,
      i => isMainRoadSideGuarded(i, side)
    )
    if (upperBeam) root.add(upperBeam)

    const lowerBeam = buildTexturedStrip(
      MAIN_ROAD_SAMPLES,
      rA,
      rB,
      0.30,
      0.42,
      0.30,
      0.42,
      railBeamMat,
      0.1,
      i => isMainRoadSideGuarded(i, side)
    )
    if (lowerBeam) root.add(lowerBeam)
  }

  // Instanced guardrail support posts & red/white delineator posts
  const postWhiteTransforms = []
  const postRedTransforms = []
  const m = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const scl = new THREE.Vector3()

  for (let i = 10; i < MAIN_ROAD_SAMPLES.length - 4; i += 2) {
    const p = MAIN_ROAD_SAMPLES[i]
    for (const side of [-1, 1]) {
      if (!isMainRoadSideGuarded(i, side)) continue
      const px = p.x + side * p.rx * (ROAD_HALF + 0.38)
      const pz = p.z + side * p.rz * (ROAD_HALF + 0.38)
      pos.set(px, p.y + 0.40, pz)
      scl.set(0.16, 0.82, 0.16)
      m.compose(pos, q, scl)
      postWhiteTransforms.push(m.clone())
      if (i % 6 === 0) {
        pos.set(px, p.y + 0.85, pz)
        scl.set(0.18, 0.16, 0.18)
        m.compose(pos, q, scl)
        postRedTransforms.push(m.clone())
      }
    }
  }

  const boxGeo = new THREE.BoxGeometry(1, 1, 1)
  const makeBatch = (matrices, mat, cast = false) => {
    if (!matrices.length) return
    const inst = new THREE.InstancedMesh(boxGeo, mat, matrices.length)
    inst.frustumCulled = false
    inst.castShadow = cast
    inst.receiveShadow = true
    matrices.forEach((mat4, idx) => inst.setMatrixAt(idx, mat4))
    inst.instanceMatrix.needsUpdate = true
    root.add(inst)
  }
  makeBatch(postWhiteTransforms, postWhiteMat, true)
  makeBatch(postRedTransforms, postRedMat)

  // 3. Hairpin Chevron Curve Warning Signs on sharp bends
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: chevronTex,
    roughness: 0.48
  })
  const signGeo = new THREE.BoxGeometry(1.1, 1.1, 0.08)
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.2, 8)
  let lastSignS = -100
  for (let i = 18; i < MAIN_ROAD_SAMPLES.length - 12; i += 4) {
    const prev = MAIN_ROAD_SAMPLES[i - 3]
    const curr = MAIN_ROAD_SAMPLES[i]
    const next = MAIN_ROAD_SAMPLES[i + 3]
    if (!curr || curr.s - lastSignS < 58) continue
    const cross = prev.tx * next.tz - prev.tz * next.tx
    if (Math.abs(cross) < 0.24) continue
    const outerSide = cross > 0 ? -1 : 1
    if (!isMainRoadSideGuarded(i, outerSide)) continue

    lastSignS = curr.s
    const sx = curr.x + outerSide * curr.rx * (ROAD_HALF + 0.95)
    const sz = curr.z + outerSide * curr.rz * (ROAD_HALF + 0.95)
    const sg = new THREE.Group()
    sg.position.set(sx, curr.y, sz)
    sg.rotation.y = Math.atan2(-curr.tx, -curr.tz) + (outerSide > 0 ? -0.35 : 0.35)
    const pole = new THREE.Mesh(poleGeo, postDarkMat)
    pole.position.y = 1.1
    pole.castShadow = true
    const board = new THREE.Mesh(signGeo, signMat)
    board.position.y = 2.05
    board.castShadow = true
    sg.add(pole, board)
    root.add(sg)
  }

  // 4. Secondary Off-Road Village Dirt Spur
  const dirtDeck = buildTexturedStrip(
    DIRT_ROAD_SAMPLES,
    -DIRT_HALF,
    DIRT_HALF,
    0.04,
    0.04,
    0.04,
    0.04,
    dirtMat,
    0.095
  )
  if (dirtDeck) root.add(dirtDeck)

  // Flat entrance welcome asphalt shoulder collar bridging x=904..942 into city z=288
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x333940, roughness: 0.9 })
  state.roadMaterials.push(apronMat)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(12, 0.08, 12.8), apronMat)
  apron.position.set(912, 0.015, 288)
  apron.receiveShadow = true
  root.add(apron)

  return root
}
