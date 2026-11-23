import * as THREE from 'three'
import { SHAN_YOMA_CONFIG } from './config.js'
import { seededRng } from './noise.js'
import {
  SHAN_PLAZAS,
  queryDirtRoad,
  queryMainRoad
} from './road.js'
import { rawShanYomaHeight, shanYomaHeightAt } from './terrain.js'

const SEED = SHAN_YOMA_CONFIG.seed

function createBoardTexture (title, subtitle, bg = '#134e3a', border = '#facc15') {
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
  ctx.font = '900 32px system-ui, Arial, sans-serif'
  ctx.fillText(title, 256, 58, 464)
  ctx.fillStyle = '#fde047'
  ctx.font = '800 21px system-ui, Arial, sans-serif'
  ctx.fillText(subtitle, 256, 108, 464)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createAwningTexture () {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')
  const stripes = 12
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#f1f5f9'
    ctx.fillRect((i * 256) / stripes, 0, 256 / stripes + 1, 128)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function addPart (parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rotY = 0, rotX = 0, rotZ = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.scale.set(sx, sy, sz)
  if (rotX || rotY || rotZ) m.rotation.set(rotX, rotY, rotZ)
  m.castShadow = cast
  m.receiveShadow = true
  parent.add(m)
  return m
}

function addSignPost (parent, x, y, z, rotY, title, subtitle, bg, border, boxGeo, cylGeo, darkMetal) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = rotY
  parent.add(g)

  addPart(g, cylGeo, darkMetal, -1.35, 1.4, 0, 0.1, 2.8, 0.1)
  addPart(g, cylGeo, darkMetal, 1.35, 1.4, 0, 0.1, 2.8, 0.1)

  const tex = createBoardTexture(title, subtitle, bg, border)
  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    roughness: 0.42
  })
  addPart(g, boxGeo, darkMetal, 0, 2.55, 0, 3.6, 1.15, 0.12)
  addPart(g, boxGeo, faceMat, 0, 2.55, 0.08, 3.45, 1.0, 0.02, 0, 0, 0, false)
  addPart(g, boxGeo, faceMat, 0, 2.55, -0.08, 3.45, 1.0, 0.02, Math.PI, 0, 0, false)
  return g
}

export function buildShanYomaLandmarks (world, parent, state) {
  const root = new THREE.Group()
  root.name = 'SHAN_YOMA_LANDMARKS'
  parent.add(root)

  const boxGeo = new THREE.BoxGeometry(1, 1, 1)
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 8)
  const sphGeo = new THREE.SphereGeometry(0.5, 10, 8)

  const woodDark = new THREE.MeshStandardMaterial({ color: 0x543822, roughness: 0.88 })
  const woodMid = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.85 })
  const woodDeck = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.86 })
  const roofCorrugated = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.65, metalness: 0.32 })
  const roofTerracotta = new THREE.MeshStandardMaterial({ color: 0x9b3f2f, roughness: 0.72 })
  const roofThatch = new THREE.MeshStandardMaterial({ color: 0x9c824e, roughness: 0.92 })
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.88 })
  const stoneBase = new THREE.MeshStandardMaterial({ color: 0x6d675d, roughness: 0.94 })
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2f3740, roughness: 0.48, metalness: 0.5 })
  const asphaltDark = new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.88 })
  const whiteLine = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 })
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    emissive: 0xffb703,
    emissiveIntensity: 0.16,
    roughness: 0.32,
    metalness: 0.45
  })
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff0be,
    emissive: 0xffbe55,
    emissiveIntensity: 0.15,
    roughness: 0.3
  })
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xd9c8a2,
    emissive: 0xffc86b,
    emissiveIntensity: 0.05,
    roughness: 0.35
  })
  state.lampMaterials.push(lanternMat)
  state.windowMaterials.push(windowGlowMat)

  // ------------------------------------------------------------------
  // 1. Mountain Highway Entrance Signpost (z = 288 shoulder, x = 946)
  // ------------------------------------------------------------------
  const entY = shanYomaHeightAt(946, 281.5, 0) ?? 0
  addSignPost(
    root,
    946,
    entY,
    281.2,
    -Math.PI / 2,
    'SHAN YOMA HILLS',
    'TEA SHOP 650M  •  SUMMIT VIEWPOINT 1.6KM →',
    '#0f4c3a',
    '#e2e8f0',
    boxGeo,
    cylGeo,
    darkMetal
  )

  // ------------------------------------------------------------------
  // 2. Halfway Myanmar Roadside Tea Shop & Scenic Parking Terrace
  // ------------------------------------------------------------------
  const tp = SHAN_PLAZAS.teaShop
  const tpW = tp.maxX - tp.minX
  const tpD = tp.maxZ - tp.minZ
  const tpCx = (tp.minX + tp.maxX) * 0.5
  const tpCz = (tp.minZ + tp.maxZ) * 0.5

  addPart(root, boxGeo, stoneBase, tpCx, tp.y - 4.2, tpCz, tpW + 1.2, 8.2, tpD + 1.2, 0, 0, 0, false)
  addPart(root, boxGeo, asphaltDark, tpCx, tp.y - 0.12, tpCz, tpW, 0.34, tpD, 0, 0, 0, false)

  // White parking bay markings facing east next to the highway
  for (let pz = tp.minZ + 4; pz <= tp.maxZ - 4; pz += 5.2) {
    addPart(root, boxGeo, whiteLine, tp.x + 8.6, tp.y + 0.06, pz, 4.4, 0.02, 0.16, 0, 0, 0, false)
  }

  // Tea Shop wooden structure on eastern side of pull-off facing WEST (-X)
  const shop = new THREE.Group()
  const shopX = tp.x + 14.2
  const shopZ = tp.z
  shop.position.set(shopX, tp.y, shopZ)
  root.add(shop)

  addPart(shop, boxGeo, woodDark, 0, 0.18, 0, 5.4, 0.36, 11.4)
  addPart(shop, boxGeo, woodMid, 1.4, 1.75, 0, 2.2, 2.8, 10.6)
  for (const sx of [-2.3, 0.1, 2.3]) {
    for (const sz of [-5.0, -1.7, 1.7, 5.0]) {
      addPart(shop, cylGeo, woodDark, sx, 1.65, sz, 0.2, 3.0, 0.2)
    }
  }

  // Pitched corrugated roof + green/white striped front awning overhanging outdoor tables
  addPart(shop, boxGeo, roofCorrugated, 0.1, 3.45, 0, 6.4, 0.18, 12.2, 0, 0, 0.18)
  const awningMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createAwningTexture(),
    roughness: 0.72,
    side: THREE.DoubleSide
  })
  addPart(shop, boxGeo, awningMat, -3.7, 2.75, -0.5, 2.8, 0.08, 9.6, 0, 0, 0.24)

  // Tea counter, silver kettles & outdoor tea tables with Myanmar low stools
  addPart(shop, boxGeo, woodDeck, -0.1, 0.95, 1.5, 0.9, 1.1, 5.4)
  addPart(shop, cylGeo, whiteLine, -0.1, 1.68, 0.4, 0.42, 0.38, 0.42)
  addPart(shop, cylGeo, whiteLine, -0.1, 1.65, 2.4, 0.36, 0.34, 0.36)

  const bluePlastic = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 })
  const redUmbrella = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.75 })
  for (const tz of [-3.4, -0.4, 2.6]) {
    addPart(shop, boxGeo, woodMid, -2.9, 0.62, tz, 1.05, 0.08, 1.3)
    addPart(shop, boxGeo, woodDark, -2.9, 0.3, tz, 0.85, 0.56, 0.14)
    for (const sz of [tz - 0.85, tz + 0.85]) {
      addPart(shop, boxGeo, bluePlastic, -2.9, 0.34, sz, 0.42, 0.36, 0.42)
    }
    if (tz !== -0.4) {
      addPart(shop, cylGeo, darkMetal, -3.3, 1.35, tz, 0.08, 2.2, 0.08)
      addPart(shop, coneGeo, redUmbrella, -3.3, 2.45, tz, 2.3, 0.6, 2.3)
    }
  }

  // Vibrant magenta bougainvillea shrub next to Tea Shop
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xd946ef, roughness: 0.8 })
  for (const [bx, by, bz, br] of [[0.4, 1.3, 5.9, 1.7], [-0.5, 2.0, 5.7, 1.3], [1.1, 1.8, 6.2, 1.2]]) {
    addPart(shop, sphGeo, blossomMat, bx, by, bz, br, br * 0.85, br)
  }

  // Warm Tea Shop porch lamps
  for (const lz of [-3.8, 0, 3.8]) {
    addPart(shop, sphGeo, lanternMat, -2.2, 2.75, lz, 0.32, 0.32, 0.32, 0, 0, 0, false)
  }
  if (typeof world.addObstacle === 'function') {
    world.addObstacle(shopX + 0.6, shopZ, 4.6, 11.4, 0.3, 6)
  }

  addSignPost(
    root,
    tp.x + 6.4,
    tp.y,
    tp.z + 13.8,
    0.15,
    'SHAN YOMA TEA SHOP',
    'FRESH HOT TEA • MOUNTAIN REST STOP',
    '#1e3a2f',
    '#facc15',
    boxGeo,
    cylGeo,
    darkMetal
  )

  // ------------------------------------------------------------------
  // 3. Cantilevered Summit Viewpoint Platform, Parking & Pavilion
  // ------------------------------------------------------------------
  const sp = SHAN_PLAZAS.summit
  const spW = sp.maxX - sp.minX
  const spD = sp.maxZ - sp.minZ
  const spCx = (sp.minX + sp.maxX) * 0.5
  const spCz = (sp.minZ + sp.maxZ) * 0.5

  addPart(root, boxGeo, stoneBase, spCx, sp.y - 7.0, spCz, spW + 2.0, 13.8, spD + 2.0, 0, 0, 0, false)
  addPart(root, boxGeo, asphaltDark, spCx, sp.y - 0.14, spCz, spW, 0.36, spD, 0, 0, 0, false)

  // Painted parking stalls along northern/eastern court edge
  for (let px = sp.minX + 6; px <= sp.maxX - 4; px += 4.8) {
    addPart(root, boxGeo, whiteLine, px, sp.y + 0.05, sp.minZ + 3.2, 0.16, 0.02, 4.8, 0, 0, 0, false)
  }

  // Cantilevered wooden observation deck extending west over the valley drop-off
  const dW = sp.deckMaxX - sp.deckMinX
  const dD = sp.deckMaxZ - sp.deckMinZ
  const dCx = (sp.deckMinX + sp.deckMaxX) * 0.5
  const dCz = (sp.deckMinZ + sp.deckMaxZ) * 0.5

  addPart(root, boxGeo, concreteMat, dCx, sp.y - 0.45, dCz, dW, 0.45, dD)
  addPart(root, boxGeo, woodDeck, dCx, sp.y - 0.12, dCz, dW + 0.4, 0.28, dD + 0.4)
  for (const px of [sp.deckMinX + 2.5, sp.deckMinX + 12.5, sp.deckMaxX - 2.5]) {
    for (const pz of [sp.deckMinZ + 2.2, sp.deckMaxZ - 2.2]) {
      addPart(root, cylGeo, concreteMat, px, sp.y - 11.5, pz, 1.15, 22.4, 1.15)
    }
  }

  // Safety railings around cantilevered deck (north, west, south edges open east into parking)
  const addDeckRail = (rx, rz, w, d) => {
    addPart(root, boxGeo, woodDark, rx, sp.y + 0.95, rz, w, 0.12, d)
    addPart(root, boxGeo, darkMetal, rx, sp.y + 0.52, rz, w * 0.99, 0.08, d * 0.99)
  }
  addDeckRail(sp.deckMinX + 0.25, dCz, 0.22, dD)
  addDeckRail(dCx, sp.deckMinZ + 0.25, dW, 0.22)
  addDeckRail(dCx, sp.deckMaxZ - 0.25, dW, 0.22)
  for (let pz = sp.deckMinZ + 0.4; pz <= sp.deckMaxZ - 0.4; pz += 3.0) {
    addPart(root, boxGeo, woodDark, sp.deckMinX + 0.25, sp.y + 0.5, pz, 0.2, 1.0, 0.2)
  }
  for (let px = sp.deckMinX + 0.4; px <= sp.deckMaxX; px += 3.2) {
    addPart(root, boxGeo, woodDark, px, sp.y + 0.5, sp.deckMinZ + 0.25, 0.2, 1.0, 0.2)
    addPart(root, boxGeo, woodDark, px, sp.y + 0.5, sp.deckMaxZ - 0.25, 0.2, 1.0, 0.2)
  }

  // Panoramic Summit Pavilion at NW corner of deck
  const pav = new THREE.Group()
  pav.position.set(sp.deckMinX + 7.2, sp.y, sp.deckMinZ + 6.8)
  root.add(pav)
  addPart(pav, cylGeo, stoneBase, 0, 0.25, 0, 8.6, 0.5, 8.6)
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI * 2) / 6
    addPart(pav, cylGeo, woodDark, Math.cos(a) * 3.4, 2.0, Math.sin(a) * 3.4, 0.28, 3.6, 0.28)
  }
  addPart(pav, coneGeo, roofTerracotta, 0, 4.45, 0, 9.8, 2.1, 9.8)
  addPart(pav, coneGeo, roofTerracotta, 0, 5.75, 0, 5.6, 1.6, 5.6)
  addPart(pav, coneGeo, goldMat, 0, 7.05, 0, 0.75, 1.4, 0.75)
  addPart(pav, sphGeo, lanternMat, 0, 3.35, 0, 0.45, 0.45, 0.45, 0, 0, 0, false)
  addPart(pav, boxGeo, woodMid, 0, 0.85, 2.1, 2.8, 0.28, 0.75)
  addPart(pav, boxGeo, woodMid, -2.1, 0.85, 0, 0.75, 0.28, 2.8)
  if (typeof world.addObstacle === 'function') {
    world.addObstacle(sp.deckMinX + 7.2, sp.deckMinZ + 6.8, 6.2, 6.2, 0.2, 7.5)
  }

  addSignPost(
    root,
    sp.maxX - 3.0,
    sp.y,
    sp.minZ + 4.0,
    -0.55,
    'SHAN YOMA SUMMIT',
    'ELEVATION 110M • PANORAMIC VIEWPOINT',
    '#172554',
    '#f59e0b',
    boxGeo,
    cylGeo,
    darkMetal
  )

  // ------------------------------------------------------------------
  // 4. Shan Valley Traditional Village & Stepped Rice Terraces
  // ------------------------------------------------------------------
  const vp = SHAN_PLAZAS.village
  const riceGreens = [0x6f9446, 0x83a44d, 0x5c843c, 0x99b35c]
  const riceBermMat = new THREE.MeshStandardMaterial({ color: 0x6e5b42, roughness: 0.94 })
  for (let tier = 0; tier < 6; tier++) {
    const rx = vp.x - 16 - tier * 5.8
    const rz = vp.z + 18 - tier * 1.5
    const rLen = 78 - tier * 4.5
    const ry = rawShanYomaHeight(rx, rz)
    const rMat = new THREE.MeshStandardMaterial({
      color: riceGreens[tier % riceGreens.length],
      roughness: 0.9
    })
    addPart(root, boxGeo, rMat, rx, ry - 0.12, rz, 6.4, 0.9, rLen, 0.14, 0, 0, false)
    addPart(root, boxGeo, riceBermMat, rx - 3.1, ry + 0.18, rz, 0.65, 0.6, rLen, 0.14, 0, 0, false)
  }

  const rng = seededRng(SEED + 1234)
  const houseSpecs = [
    [-16, -24, 0.3], [-20, -6, 1.2], [-18, 14, -0.4], [-14, 30, 0.8],
    [14, -22, -0.7], [17, -4, 0.2], [16, 16, -1.1], [15, 34, 0.4],
    [2, -32, 0.1], [-2, 36, -0.2]
  ]
  for (let hIdx = 0; hIdx < houseSpecs.length; hIdx++) {
    const [ox, oz, rot] = houseSpecs[hIdx]
    const hx = vp.x + ox
    const hz = vp.z + oz
    const dHit = queryDirtRoad(hx, hz, null, 12)
    const mHit = queryMainRoad(hx, hz, null, 15)
    if ((dHit && dHit.dist < 6.4) || (mHit && mHit.dist < 10)) continue

    const hy = shanYomaHeightAt(hx, hz, 20) ?? vp.y
    const hg = new THREE.Group()
    hg.position.set(hx, hy, hz)
    hg.rotation.y = rot
    root.add(hg)

    const w = 4.6 + rng() * 1.6
    const d = 4.2 + rng() * 1.4
    // Traditional raised bamboo-and-teak stilt structure
    addPart(hg, boxGeo, woodMid, 0, 0.45, 0, w + 0.4, 0.9, d + 0.4)
    addPart(hg, boxGeo, hIdx % 2 === 0 ? woodDeck : woodMid, 0, 2.0, 0, w, 2.2, d)
    addPart(hg, boxGeo, windowGlowMat, 0, 2.0, -d / 2 - 0.04, w * 0.45, 0.72, 0.06, 0, 0, 0, false)
    addPart(hg, coneGeo, hIdx % 3 === 0 ? roofCorrugated : roofThatch, 0, 3.85, 0, Math.max(w, d) * 1.55, 1.75, Math.max(w, d) * 1.55, Math.PI / 4)

    if (typeof world.addObstacle === 'function') {
      world.addObstacle(hx, hz, w + 0.6, d + 0.6, 0.2, 4.8)
    }

    // Hearth chimney smoke plumes on select village homes
    if (hIdx === 1 || hIdx === 5 || hIdx === 8) {
      const smokeMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.34,
        depthWrite: false
      })
      state.smokeMaterials.push(smokeMat)
      for (let p = 0; p < 3; p++) {
        const puff = addPart(root, sphGeo, smokeMat, hx + p * 0.8, hy + 5.2 + p * 2.4, hz, 1.4 + p * 0.55, 1.2 + p * 0.45, 1.4 + p * 0.55, 0, 0, 0, false)
        state.smokePuffs.push({
          mesh: puff,
          baseX: hx,
          baseY: hy + 4.8,
          baseZ: hz,
          phase: hIdx * 1.7 + p * 2.1
        })
      }
    }
  }

  // Small village monastery stupa on the gentle northern slope
  const stX = vp.x - 10
  const stZ = vp.z - 38
  const stY = shanYomaHeightAt(stX, stZ, 20) ?? vp.y + 3
  const vStupa = new THREE.Group()
  vStupa.position.set(stX, stY, stZ)
  root.add(vStupa)
  addPart(vStupa, boxGeo, whiteLine, 0, 0.6, 0, 7.2, 1.2, 7.2)
  addPart(vStupa, boxGeo, whiteLine, 0, 1.6, 0, 5.0, 0.8, 5.0)
  addPart(vStupa, cylGeo, goldMat, 0, 3.2, 0, 2.8, 2.5, 2.8)
  addPart(vStupa, coneGeo, goldMat, 0, 5.8, 0, 2.2, 3.8, 2.2)
  if (typeof world.addObstacle === 'function') {
    world.addObstacle(stX, stZ, 7.4, 7.4, 0.2, 8.2)
  }

  addSignPost(
    root,
    vp.x + 8.5,
    vp.y,
    vp.z + 24,
    -0.3,
    'SHAN VALLEY VILLAGE',
    'TRADITIONAL SETTLEMENT & RICE TERRACES',
    '#451a03',
    '#fde047',
    boxGeo,
    cylGeo,
    darkMetal
  )

  return root
}
