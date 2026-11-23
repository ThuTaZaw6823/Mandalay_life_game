import * as THREE from 'three'
import { MANDALAY_HILL_CONFIG } from './config.js'
import { seededRng } from '../shan-yoma/noise.js'
import {
  HILL_ROAD_SAMPLES,
  HILL_PLAZAS,
  TURNOUT_ANCHOR,
  isHillRoadSideGuarded
} from './road.js'
import { rawMandalayHillHeight } from './terrain.js'

const SEED = MANDALAY_HILL_CONFIG.seed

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

  const rng = seededRng(SEED + 601)
  for (let i = 0; i < 6000; i++) {
    const gx = rng() * w
    const gy = rng() * h
    const v = 42 + Math.floor(rng() * 32)
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`
    ctx.fillRect(gx, gy, 2, 3)
  }

  // Subtle dual-lane tire tracks
  ctx.fillStyle = 'rgba(20, 24, 28, 0.22)'
  ctx.fillRect(w * 0.22, 0, w * 0.14, h)
  ctx.fillRect(w * 0.64, 0, w * 0.14, h)

  // Shoulders & crisp edge lines
  ctx.fillStyle = '#5c5850'
  ctx.fillRect(0, 0, w * 0.04, h)
  ctx.fillRect(w * 0.96, 0, w * 0.04, h)

  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(w * 0.062, 0, w * 0.022, h)
  ctx.fillRect(w * 0.916, 0, w * 0.022, h)

  // Centerline: alternating golden highway dashes
  ctx.fillStyle = '#eab308'
  ctx.fillRect(w * 0.486, 18, w * 0.028, h * 0.66)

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
  ctx.fillStyle = '#686258'
  ctx.fillRect(0, 0, s, s)

  const rng = seededRng(SEED + 709)
  const rows = 8
  const rh = s / rows
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 18
    for (let x = -off; x < s; x += 34) {
      const shade = 96 + Math.floor(rng() * 34)
      ctx.fillStyle = `rgb(${shade + 6},${shade + 2},${shade - 6})`
      ctx.fillRect(x + 2, r * rh + 2, 30, rh - 4)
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
  const s = 128
  const c = document.createElement('canvas')
  c.width = s
  c.height = s
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#eab308'
  ctx.fillRect(0, 0, s, s)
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

function createSignTexture (title, sub, bg = '#0f4c3a', border = '#facc15') {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 160
  const ctx = c.getContext('2d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 160)
  ctx.strokeStyle = border
  ctx.lineWidth = 8
  ctx.strokeRect(8, 8, 496, 144)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 30px system-ui, Arial, sans-serif'
  ctx.fillText(title, 256, 58, 464)
  ctx.fillStyle = '#fde047'
  ctx.font = '800 20px system-ui, Arial, sans-serif'
  ctx.fillText(sub, 256, 108, 464)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function buildAdaptiveStrip (
  samples,
  getLatA,
  getLatB,
  yBotA,
  yTopA,
  yBotB,
  yTopB,
  material,
  uvRepeatPerMeter = 0.08,
  segFilter = null
) {
  const positions = []
  const uvs = []
  const indices = []
  let vtx = 0

  const pushQuad = (a, b, c, d, s0, s1) => {
    positions.push(...a, ...b, ...c, ...d)
    const v0 = s0 * uvRepeatPerMeter
    const v1 = s1 * uvRepeatPerMeter
    uvs.push(0, v0, 1, v0, 1, v1, 0, v1)
    indices.push(vtx, vtx + 1, vtx + 2, vtx, vtx + 2, vtx + 3)
    vtx += 4
  }

  for (let i = 0; i < samples.length - 1; i++) {
    if (segFilter && !segFilter(i)) continue
    const p0 = samples[i]
    const p1 = samples[i + 1]
    const l0A = getLatA(p0, i)
    const l0B = getLatB(p0, i)
    const l1A = getLatA(p1, i + 1)
    const l1B = getLatB(p1, i + 1)

    const bot0A = [p0.x + p0.rx * l0A, p0.y + yBotA, p0.z + p0.rz * l0A]
    const bot0B = [p0.x + p0.rx * l0B, p0.y + yBotB, p0.z + p0.rz * l0B]
    const bot1A = [p1.x + p1.rx * l1A, p1.y + yBotA, p1.z + p1.rz * l1A]
    const bot1B = [p1.x + p1.rx * l1B, p1.y + yBotB, p1.z + p1.rz * l1B]

    if (yTopA === yBotA && yTopB === yBotB) {
      pushQuad(bot0A, bot0B, bot1B, bot1A, p0.s, p1.s)
    } else {
      const top0A = [p0.x + p0.rx * l0A, p0.y + yTopA, p0.z + p0.rz * l0A]
      const top0B = [p0.x + p0.rx * l0B, p0.y + yTopB, p0.z + p0.rz * l0B]
      const top1A = [p1.x + p1.rx * l1A, p1.y + yTopA, p1.z + p1.rz * l1A]
      const top1B = [p1.x + p1.rx * l1B, p1.y + yTopB, p1.z + p1.rz * l1B]
      pushQuad(top0A, top0B, top1B, top1A, p0.s, p1.s)
      pushQuad(bot0A, top0A, top1A, bot1A, p0.s, p1.s)
      pushQuad(top0B, bot0B, bot1B, top1B, p0.s, p1.s)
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
  mesh.castShadow = yTopA > yBotA + 0.12
  return mesh
}

function addMesh (parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rotY = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.scale.set(sx, sy, sz)
  if (rotY) m.rotation.y = rotY
  m.castShadow = cast
  m.receiveShadow = true
  parent.add(m)
  return m
}

export function buildMandalayHillRoadMeshes (parent, state) {
  const root = new THREE.Group()
  root.name = 'MANDALAY_HILL_ROAD_SYSTEM'
  parent.add(root)

  const boxGeo = new THREE.BoxGeometry(1, 1, 1)
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 8)
  const sphGeo = new THREE.SphereGeometry(0.5, 8, 8)

  const asphaltTex = createAsphaltTexture()
  const wallTex = createStoneWallTexture()
  if (wallTex) wallTex.repeat.set(1, 2.2)

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: asphaltTex ? 0xffffff : 0x353b42,
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide
  })
  state.roadMaterials.push(asphaltMat)

  const stoneMat = new THREE.MeshStandardMaterial({
    color: wallTex ? 0xffffff : 0x6f685d,
    map: wallTex,
    roughness: 0.92,
    side: THREE.DoubleSide
  })
  const creamStone = new THREE.MeshStandardMaterial({ color: 0xede2cf, roughness: 0.8 })
  const wallRed = new THREE.MeshStandardMaterial({ color: 0xaf3b30, roughness: 0.78 })
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.45, metalness: 0.52 })
  const railWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68 })
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    emissive: 0xffb703,
    emissiveIntensity: 0.18,
    roughness: 0.28,
    metalness: 0.52
  })
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfff0be,
    emissive: 0xffbe55,
    emissiveIntensity: 0.14,
    roughness: 0.28
  })
  state.goldMaterials.push(goldMat)
  state.lampMaterials.push(lampHeadMat)

  // 1. Main winding asphalt road ribbon with curvature-adaptive width
  const roadDeck = buildAdaptiveStrip(
    HILL_ROAD_SAMPLES,
    p => -p.halfWidth,
    p => p.halfWidth,
    0.055,
    0.055,
    0.055,
    0.055,
    asphaltMat,
    0.085
  )
  if (roadDeck) root.add(roadDeck)

  // Solid coursed-stone retaining walls along both flanks so zero curves float
  for (const side of [-1, 1]) {
    const wall = buildAdaptiveStrip(
      HILL_ROAD_SAMPLES,
      p => (side < 0 ? -(p.halfWidth + 0.65) : p.halfWidth - 0.1),
      p => (side < 0 ? -(p.halfWidth - 0.1) : p.halfWidth + 0.65),
      -13.5,
      0.04,
      -13.5,
      0.04,
      stoneMat,
      0.13,
      i => {
        const p = HILL_ROAD_SAMPLES[i]
        if (p.z >= -989 || (p.x >= 166 && p.z <= -1153)) return false
        const probeH = rawMandalayHillHeight(p.x + side * p.rx * (p.halfWidth + 2.4), p.z + side * p.rz * (p.halfWidth + 2.4))
        return probeH < p.y - 0.45
      }
    )
    if (wall) root.add(wall)
  }

  // 2. White parapet stone-and-steel guardrails + alternating red/white curb blocks
  for (const side of [-1, 1]) {
    const railUpper = buildAdaptiveStrip(
      HILL_ROAD_SAMPLES,
      p => (side < 0 ? -(p.halfWidth + 0.46) : p.halfWidth + 0.30),
      p => (side < 0 ? -(p.halfWidth + 0.30) : p.halfWidth + 0.46),
      0.58,
      0.76,
      0.58,
      0.76,
      railWhiteMat,
      0.1,
      i => isHillRoadSideGuarded(i, side)
    )
    if (railUpper) root.add(railUpper)

    const curbRed = buildAdaptiveStrip(
      HILL_ROAD_SAMPLES,
      p => (side < 0 ? -(p.halfWidth + 0.30) : p.halfWidth + 0.05),
      p => (side < 0 ? -(p.halfWidth + 0.05) : p.halfWidth + 0.30),
      0.03,
      0.22,
      0.03,
      0.22,
      wallRed,
      0.1,
      i => isHillRoadSideGuarded(i, side) && Math.floor(i / 2) % 2 === 0
    )
    if (curbRed) root.add(curbRed)

    const curbWhite = buildAdaptiveStrip(
      HILL_ROAD_SAMPLES,
      p => (side < 0 ? -(p.halfWidth + 0.30) : p.halfWidth + 0.05),
      p => (side < 0 ? -(p.halfWidth + 0.05) : p.halfWidth + 0.30),
      0.03,
      0.22,
      0.03,
      0.22,
      railWhiteMat,
      0.1,
      i => isHillRoadSideGuarded(i, side) && Math.floor(i / 2) % 2 !== 0
    )
    if (curbWhite) root.add(curbWhite)
  }

  // Instanced concrete parapet posts, road light poles & warm lanterns
  const postEntries = []
  const lampPoleEntries = []
  const lampHeadEntries = []
  const m = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const scl = new THREE.Vector3()

  for (let i = 10; i < HILL_ROAD_SAMPLES.length - 4; i++) {
    const p = HILL_ROAD_SAMPLES[i]
    if (i % 2 === 0) {
      for (const side of [-1, 1]) {
        if (!isHillRoadSideGuarded(i, side)) continue
        const px = p.x + side * p.rx * (p.halfWidth + 0.38)
        const pz = p.z + side * p.rz * (p.halfWidth + 0.38)
        pos.set(px, p.y + 0.44, pz)
        scl.set(0.22, 0.86, 0.22)
        m.compose(pos, q, scl)
        postEntries.push(m.clone())
      }
    }
    if (i % 14 === 6) {
      const side = i % 28 < 14 ? 1 : -1
      const lx = p.x + side * p.rx * (p.halfWidth + 0.72)
      const lz = p.z + side * p.rz * (p.halfWidth + 0.72)
      pos.set(lx, p.y + 2.8, lz)
      scl.set(0.18, 5.6, 0.18)
      m.compose(pos, q, scl)
      lampPoleEntries.push(m.clone())

      const hx = p.x + side * p.rx * (p.halfWidth + 0.25)
      const hz = p.z + side * p.rz * (p.halfWidth + 0.25)
      pos.set(hx, p.y + 5.6, hz)
      scl.set(0.45, 0.34, 0.45)
      m.compose(pos, q, scl)
      lampHeadEntries.push(m.clone())
    }
  }

  const pushInst = (geo, mat, matrices, cast = false) => {
    if (!matrices.length) return
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length)
    inst.frustumCulled = false
    inst.castShadow = cast
    inst.receiveShadow = true
    matrices.forEach((mat4, idx) => inst.setMatrixAt(idx, mat4))
    inst.instanceMatrix.needsUpdate = true
    root.add(inst)
  }
  pushInst(boxGeo, creamStone, postEntries, true)
  pushInst(cylGeo, darkMetal, lampPoleEntries, true)
  pushInst(sphGeo, lampHeadMat, lampHeadEntries)

  // 3. Hairpin Chevron Warning Signs on outside apexes facing uphill drivers
  const chevMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createChevronTexture(),
    roughness: 0.45
  })
  const chevGeo = new THREE.BoxGeometry(1.15, 1.15, 0.08)
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.2, 8)
  let lastSignS = -100
  for (let i = 18; i < HILL_ROAD_SAMPLES.length - 14; i += 4) {
    const prev = HILL_ROAD_SAMPLES[i - 3]
    const curr = HILL_ROAD_SAMPLES[i]
    const next = HILL_ROAD_SAMPLES[i + 3]
    if (!curr || curr.s - lastSignS < 55) continue
    const cross = prev.tx * next.tz - prev.tz * next.tx
    if (Math.abs(cross) < 0.22) continue
    const outerSide = cross > 0 ? -1 : 1
    if (!isHillRoadSideGuarded(i, outerSide)) continue

    lastSignS = curr.s
    const sx = curr.x + outerSide * curr.rx * (curr.halfWidth + 0.85)
    const sz = curr.z + outerSide * curr.rz * (curr.halfWidth + 0.85)
    const sg = new THREE.Group()
    sg.position.set(sx, curr.y, sz)
    sg.rotation.y = Math.atan2(-curr.tx, -curr.tz) + (outerSide > 0 ? -0.3 : 0.3)
    const pole = new THREE.Mesh(poleGeo, darkMetal)
    pole.position.y = 1.1
    pole.castShadow = true
    const board = new THREE.Mesh(chevGeo, chevMat)
    board.position.y = 2.05
    board.castShadow = true
    sg.add(pole, board)
    root.add(sg)
  }

  // 4. City Tie-in Apron (180, -966..-990), Burmese Welcome Gate Archway & Wayfinding Sign
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x333940, roughness: 0.9 })
  state.roadMaterials.push(apronMat)
  addMesh(root, boxGeo, apronMat, 180, 0.04, -975, 13.0, 0.08, 32, 0, false)

  const arch = new THREE.Group()
  arch.position.set(180, 0, -982)
  root.add(arch)
  for (const sx of [-1, 1]) {
    addMesh(arch, boxGeo, wallRed, sx * 7.4, 1.1, 0, 2.4, 2.2, 2.4)
    addMesh(arch, boxGeo, creamStone, sx * 7.4, 4.2, 0, 1.9, 4.4, 1.9)
    addMesh(arch, coneGeo, goldMat, sx * 7.4, 7.2, 0, 2.6, 2.1, 2.6)
    addMesh(arch, boxGeo, creamStone, sx * 12.6, 0.85, 1.6, 8.6, 1.7, 0.65)
    addMesh(arch, boxGeo, wallRed, sx * 12.6, 1.75, 1.6, 8.8, 0.24, 0.8)
  }
  addMesh(arch, boxGeo, creamStone, 0, 6.8, 0, 16.8, 1.25, 2.2)
  addMesh(arch, boxGeo, goldMat, 0, 6.8, 1.15, 9.8, 0.9, 0.14)
  addMesh(arch, boxGeo, goldMat, 0, 6.8, -1.15, 9.8, 0.9, 0.14)
  for (let t = 0; t < 3; t++) {
    const f = 1 - t * 0.28
    addMesh(arch, boxGeo, wallRed, 0, 7.95 + t * 1.15, 0, 16.2 * f, 0.85, 3.6 * f)
    addMesh(arch, boxGeo, goldMat, 0, 8.43 + t * 1.15, 0, 16.8 * f, 0.18, 4.0 * f)
  }
  addMesh(arch, coneGeo, goldMat, 0, 12.1, 0, 2.2, 3.0, 2.2)
  for (const [cx, cz] of [[165, -984], [195, -984]]) {
    addMesh(root, boxGeo, creamStone, cx, 1.6, cz, 5.0, 3.2, 4.2)
    addMesh(root, coneGeo, wallRed, cx, 4.0, cz, 6.6, 1.9, 5.6)
  }

  // Highway Entrance Directional Sign on eastern shoulder
  const signGrp = new THREE.Group()
  signGrp.position.set(189.2, 0, -969.5)
  root.add(signGrp)
  addMesh(signGrp, cylGeo, darkMetal, -1.3, 1.35, 0, 0.12, 2.7, 0.12)
  addMesh(signGrp, cylGeo, darkMetal, 1.3, 1.35, 0, 0.12, 2.7, 0.12)
  const signFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createSignTexture('MANDALAY HILL ROAD', 'SUMMIT PARKING & PAGODA 670M ↑'),
    roughness: 0.4
  })
  addMesh(signGrp, boxGeo, darkMetal, 0, 2.55, 0, 3.5, 1.12, 0.12)
  addMesh(signGrp, boxGeo, signFaceMat, 0, 2.55, 0.08, 3.35, 0.98, 0.02, 0, false)
  addMesh(signGrp, boxGeo, signFaceMat, 0, 2.55, -0.08, 3.35, 0.98, 0.02, Math.PI, false)

  // 5. Mid-Hill Scenic Turnout Lookout Terrace & Rest Pavilion (Hairpin 2)
  const tp = HILL_PLAZAS.turnout
  const padCylGeo = new THREE.CylinderGeometry(tp.radius + 0.4, tp.radius + 1.2, 16, 24)
  const padBase = new THREE.Mesh(padCylGeo, stoneMat)
  padBase.position.set(tp.x, tp.y - 8.12, tp.z)
  padBase.receiveShadow = true
  root.add(padBase)

  const padTopGeo = new THREE.CylinderGeometry(tp.radius, tp.radius, 0.28, 24)
  const padTop = new THREE.Mesh(padTopGeo, apronMat)
  padTop.position.set(tp.x, tp.y - 0.1, tp.z)
  padTop.receiveShadow = true
  root.add(padTop)

  // Viewing balustrade posts along the outer arc away from the highway mouth
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    const bx = tp.x + Math.cos(a) * (tp.radius - 0.45)
    const bz = tp.z + Math.sin(a) * (tp.radius - 0.45)
    if (Math.hypot(bx - TURNOUT_ANCHOR.x, bz - TURNOUT_ANCHOR.z) < 7.2) continue
    addMesh(root, boxGeo, creamStone, bx, tp.y + 0.52, bz, 0.45, 1.0, 0.45)
    addMesh(root, boxGeo, wallRed, bx, tp.y + 1.06, bz, 0.56, 0.14, 0.56)
  }

  // Open-sided octagonal red-roofed rest gazebo perched at SW lookout edge
  const gz = new THREE.Group()
  gz.position.set(tp.x - 5.2, tp.y, tp.z + 1.5)
  root.add(gz)
  addMesh(gz, new THREE.CylinderGeometry(3.8, 4.0, 0.4, 8), creamStone, 0, 0.2, 0, 1, 1, 1)
  for (let k = 0; k < 6; k++) {
    const ka = (k * Math.PI * 2) / 6
    addMesh(gz, cylGeo, wallRed, Math.cos(ka) * 2.6, 1.75, Math.sin(ka) * 2.6, 0.22, 3.1, 0.22)
  }
  addMesh(gz, coneGeo, wallRed, 0, 4.15, 0, 7.8, 2.0, 7.8)
  addMesh(gz, coneGeo, goldMat, 0, 5.45, 0, 0.65, 1.2, 0.65)
  addMesh(gz, sphGeo, lampHeadMat, 0, 3.15, 0, 0.4, 0.4, 0.4, 0, false)

  return root
}
