import * as THREE from 'three'
import { MANDALAY_HILL_CONFIG } from './config.js'
import { HILL_PLAZAS, HILL_STAIRS } from './road.js'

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

function buildLatheStupaGeo () {
  const pts = [
    new THREE.Vector2(5.8, 0.0),
    new THREE.Vector2(5.6, 0.8),
    new THREE.Vector2(4.8, 1.8),
    new THREE.Vector2(4.4, 3.0),
    new THREE.Vector2(4.7, 5.2),
    new THREE.Vector2(4.1, 7.6),
    new THREE.Vector2(2.6, 9.8),
    new THREE.Vector2(1.85, 11.4),
    new THREE.Vector2(1.55, 13.6),
    new THREE.Vector2(1.05, 16.4),
    new THREE.Vector2(0.55, 19.6),
    new THREE.Vector2(0.22, 22.8),
    new THREE.Vector2(0.05, 25.0)
  ]
  return new THREE.LatheGeometry(pts, 20)
}

export function buildMandalayHillPagodaComplex (world, parent, state) {
  const root = new THREE.Group()
  root.name = 'MANDALAY_HILL_PAGODA_COMPLEX'
  parent.add(root)

  const boxGeo = new THREE.BoxGeometry(1, 1, 1)
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12)
  const octGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8)
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 8)
  const sphGeo = new THREE.SphereGeometry(0.5, 10, 8)
  const stupaLatheGeo = buildLatheStupaGeo()

  const creamMarble = new THREE.MeshStandardMaterial({ color: 0xf1e7d5, roughness: 0.78 })
  const tileDeck = new THREE.MeshStandardMaterial({ color: 0xe6d8c1, roughness: 0.82 })
  const masonryStone = new THREE.MeshStandardMaterial({ color: 0x767065, roughness: 0.92 })
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x2d343d, roughness: 0.88 })
  state.roadMaterials.push(asphaltMat)

  const wallRed = new THREE.MeshStandardMaterial({ color: 0xac372b, roughness: 0.74 })
  const emeraldTrim = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.72 })
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x4f3320, roughness: 0.86 })
  const whitePaint = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 })
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.45, metalness: 0.5 })

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf6c952,
    emissive: 0xffb703,
    emissiveIntensity: 0.22,
    roughness: 0.26,
    metalness: 0.58
  })
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffbe55,
    emissiveIntensity: 0.16,
    roughness: 0.25
  })
  state.goldMaterials.push(goldMat)
  state.lampMaterials.push(lanternMat)

  const addPyatthat = (px, py, pz, spanX, spanZ, wallH, tiers = 3, withBellTop = false, openPillars = false) => {
    const pg = new THREE.Group()
    pg.position.set(px, py, pz)
    root.add(pg)

    addPart(pg, boxGeo, wallRed, 0, 0.18, 0, spanX + 1.8, 0.36, spanZ + 1.8)
    addPart(pg, boxGeo, creamMarble, 0, 0.62, 0, spanX + 1.3, 0.54, spanZ + 1.3)

    if (openPillars) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addPart(pg, cylGeo, wallRed, sx * spanX * 0.42, 0.9 + wallH * 0.5, sz * spanZ * 0.42, 0.42, wallH, 0.42)
        }
      }
    } else {
      addPart(pg, boxGeo, creamMarble, 0, 0.9 + wallH * 0.46, 0, spanX * 0.74, wallH * 0.92, spanZ * 0.74)
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addPart(pg, cylGeo, goldMat, sx * spanX * 0.44, 0.9 + wallH * 0.5, sz * spanZ * 0.44, 0.34, wallH, 0.34)
        }
      }
    }

    let topY = 0.9 + wallH
    for (let t = 0; t < tiers; t++) {
      const f = 1 - t * 0.27
      addPart(pg, boxGeo, wallRed, 0, topY + 0.4, 0, (spanX + 2.0) * f, 0.62, (spanZ + 2.0) * f)
      addPart(pg, boxGeo, goldMat, 0, topY + 0.76, 0, (spanX + 2.4) * f, 0.16, (spanZ + 2.4) * f)
      topY += 0.92
    }

    if (withBellTop) {
      addPart(pg, cylGeo, goldMat, 0, topY + 0.8, 0, spanX * 0.22, 1.6, spanX * 0.22)
      addPart(pg, coneGeo, goldMat, 0, topY + 2.55, 0, spanX * 0.3, 2.3, spanX * 0.3)
    } else {
      addPart(pg, coneGeo, goldMat, 0, topY + 1.25, 0, spanX * 0.28, 2.5, spanX * 0.28)
    }
    addPart(pg, sphGeo, lanternMat, 0, 0.9 + wallH * 0.75, 0, 0.4, 0.4, 0.4, 0, 0, 0, false)
    return pg
  }

  const addRailingSegment = (rx, ry, rz, len, axis = 'x', withSpire = false) => {
    const isX = axis === 'x'
    addPart(root, boxGeo, creamMarble, rx, ry + 0.48, rz, isX ? len : 0.42, 0.96, isX ? 0.42 : len)
    addPart(root, boxGeo, wallRed, rx, ry + 1.02, rz, isX ? len + 0.12 : 0.52, 0.14, isX ? 0.52 : len + 0.12)
    if (withSpire) {
      addPart(root, coneGeo, goldMat, rx, ry + 1.45, rz, 0.55, 0.8, 0.55)
    }
  }

  // ------------------------------------------------------------------
  // 1. Upper Summit Parking Plaza (y = 46.0m)
  // ------------------------------------------------------------------
  const pp = HILL_PLAZAS.parking
  const ppW = pp.maxX - pp.minX
  const ppD = pp.maxZ - pp.minZ
  const ppCx = (pp.minX + pp.maxX) * 0.5
  const ppCz = (pp.minZ + pp.maxZ) * 0.5

  addPart(root, boxGeo, masonryStone, ppCx, pp.y - 9.2, ppCz, ppW + 2.2, 18.0, ppD + 2.2, 0, 0, 0, false)
  addPart(root, boxGeo, asphaltMat, ppCx, pp.y - 0.14, ppCz, ppW, 0.32, ppD, 0, 0, 0, false)

  // Painted parking stalls along Eastern & Southern parking bays
  for (let pz = pp.minZ + 5; pz <= pp.maxZ - 5; pz += 4.5) {
    addPart(root, boxGeo, whitePaint, pp.maxX - 4.6, pp.y + 0.03, pz, 5.2, 0.02, 0.16, 0, 0, 0, false)
  }
  for (let px = pp.minX + 14; px <= pp.maxX - 10; px += 4.6) {
    addPart(root, boxGeo, whitePaint, px, pp.y + 0.03, pp.maxZ - 3.8, 0.16, 0.02, 4.8, 0, 0, 0, false)
  }

  // Parking perimeter balustrade (West opening at z in [-1168..-1156] for road, North opening x in [194.4..205.6] for stairs)
  for (let px = pp.minX + 1.5; px <= pp.maxX - 1.5; px += 4.8) {
    addRailingSegment(px, pp.y, pp.maxZ - 0.35, 4.6, 'x', px === pp.minX + 1.5 || px > pp.maxX - 5)
    if (px < 194.2 || px > 205.8) {
      addRailingSegment(px, pp.y, pp.minZ + 0.35, 4.4, 'x', false)
    }
  }
  for (let pz = pp.minZ + 1.5; pz <= pp.maxZ - 1.5; pz += 4.8) {
    addRailingSegment(pp.maxX - 0.35, pp.y, pz, 4.6, 'z', false)
    if (Math.abs(pz + 1162) > 6.2) {
      addRailingSegment(pp.minX + 0.35, pp.y, pz, 4.6, 'z', false)
    }
  }

  // SW Open Sunset Rest Pavilion (Zayat) on Parking Terrace + Gate Lanterns
  const zayat = new THREE.Group()
  zayat.position.set(pp.minX + 5.6, pp.y, pp.maxZ - 5.2)
  root.add(zayat)
  addPart(zayat, octGeo, creamMarble, 0, 0.24, 0, 7.2, 0.48, 7.2)
  for (let k = 0; k < 6; k++) {
    const ka = (k * Math.PI * 2) / 6
    addPart(zayat, cylGeo, darkWood, Math.cos(ka) * 2.5, 1.85, Math.sin(ka) * 2.5, 0.24, 3.2, 0.24)
  }
  addPart(zayat, coneGeo, wallRed, 0, 4.2, 0, 8.2, 2.1, 8.2)
  addPart(zayat, coneGeo, goldMat, 0, 5.55, 0, 0.7, 1.25, 0.7)
  addPart(zayat, sphGeo, lanternMat, 0, 3.1, 0, 0.42, 0.42, 0.42, 0, 0, 0, false)
  if (typeof world.addObstacle === 'function') {
    world.addObstacle(pp.minX + 5.6, pp.maxZ - 5.2, 5.2, 5.2, 0.2, 5.5)
  }

  for (const [lx, lz] of [[pp.minX + 12, pp.minZ + 2], [pp.maxX - 3, pp.minZ + 2], [pp.maxX - 3, pp.maxZ - 2]]) {
    addPart(root, cylGeo, darkMetal, lx, pp.y + 2.4, lz, 0.16, 4.8, 0.16)
    addPart(root, sphGeo, lanternMat, lx, pp.y + 4.9, lz, 0.48, 0.48, 0.48, 0, 0, 0, false)
  }

  // ------------------------------------------------------------------
  // 2. Grand Covered Ceremonial Stairway (Parking y=46m -> Summit y=62m)
  // ------------------------------------------------------------------
  const gs = HILL_STAIRS.grand
  const gsDx = gs.x1 - gs.x0
  const gsDz = gs.z1 - gs.z0
  const gsLen = Math.hypot(gsDx, gsDz)
  const gsRise = gs.y1 - gs.y0
  const gsSlopeAng = Math.atan2(gsRise, gsLen)

  // Solid stone buttress under steps
  addPart(
    root,
    boxGeo,
    masonryStone,
    gs.x0,
    (gs.y0 + gs.y1) * 0.5 - 4.2,
    (gs.z0 + gs.z1) * 0.5,
    gs.halfW * 2 + 1.4,
    8.8,
    gsLen + 2.0,
    0,
    gsSlopeAng * 0.45,
    0,
    false
  )

  const grandSteps = 28
  for (let s = 0; s < grandSteps; s++) {
    const f = (s + 0.5) / grandSteps
    const sy = gs.y0 + f * gsRise
    const sz = gs.z0 + f * gsDz
    addPart(root, boxGeo, tileDeck, gs.x0, sy - 0.28, sz, gs.halfW * 2, 0.65, gsLen / grandSteps + 0.25)
  }

  // Inclined side parapet walls & covered crimson/gold corridor canopy
  const hypLen = Math.hypot(gsLen, gsRise)
  for (const side of [-1, 1]) {
    const bx = gs.x0 + side * (gs.halfW + 0.4)
    addPart(
      root,
      boxGeo,
      creamMarble,
      bx,
      (gs.y0 + gs.y1) * 0.5 + 0.45,
      (gs.z0 + gs.z1) * 0.5,
      0.75,
      1.1,
      hypLen,
      0,
      gsSlopeAng,
      0
    )
    addPart(
      root,
      boxGeo,
      wallRed,
      bx,
      (gs.y0 + gs.y1) * 0.5 + 1.05,
      (gs.z0 + gs.z1) * 0.5,
      0.85,
      0.18,
      hypLen,
      0,
      gsSlopeAng,
      0
    )

    // Twin golden Chinthe guardian lions at foot of stairway
    const cg = new THREE.Group()
    cg.position.set(gs.x0 + side * 5.8, pp.y, gs.z0 + 1.4)
    root.add(cg)
    addPart(cg, boxGeo, creamMarble, 0, 0.65, 0, 1.8, 1.3, 2.2)
    addPart(cg, boxGeo, goldMat, 0, 1.85, 0, 1.1, 1.2, 1.4)
    addPart(cg, sphGeo, goldMat, 0, 2.65, 0.35, 1.15, 1.15, 1.15)
  }

  // Corridor pillars & vaulted red-and-gold canopy roof over Grand Stairway
  for (let c = 0; c <= 4; c++) {
    const f = c / 4
    const cy = gs.y0 + f * gsRise
    const cz = gs.z0 + f * gsDz
    for (const side of [-1, 1]) {
      addPart(root, cylGeo, creamMarble, gs.x0 + side * 5.2, cy + 2.0, cz, 0.34, 4.0, 0.34)
    }
    if (c < 4) {
      addPart(root, sphGeo, lanternMat, gs.x0, cy + 3.85, cz - 2.6, 0.4, 0.4, 0.4, 0, 0, 0, false)
    }
  }
  addPart(
    root,
    boxGeo,
    wallRed,
    gs.x0,
    (gs.y0 + gs.y1) * 0.5 + 4.3,
    (gs.z0 + gs.z1) * 0.5,
    gs.halfW * 2 + 1.8,
    0.45,
    hypLen + 1.4,
    0,
    gsSlopeAng,
    0
  )
  addPart(
    root,
    boxGeo,
    goldMat,
    gs.x0,
    (gs.y0 + gs.y1) * 0.5 + 4.65,
    (gs.z0 + gs.z1) * 0.5,
    1.1,
    0.26,
    hypLen + 1.6,
    0,
    gsSlopeAng,
    0
  )

  // Flanking Pyatthat gate towers at bottom & top of Grand Stairway
  for (const side of [-1, 1]) {
    addPyatthat(gs.x0 + side * 8.2, pp.y, gs.z0 - 0.8, 4.4, 4.4, 3.6, 3, false)
    addPyatthat(gs.x0 + side * 8.2, HILL_PLAZAS.summit.y, gs.z1 + 0.8, 4.4, 4.4, 3.4, 2, false)
  }

  // ------------------------------------------------------------------
  // 3. Western Scenic Covered Stairway (Saungdan) with 3 Pyatthat Landings
  // ------------------------------------------------------------------
  for (const fl of HILL_STAIRS.westFlights) {
    const fdx = fl.x1 - fl.x0
    const fdz = fl.z1 - fl.z0
    const flLen = Math.hypot(fdx, fdz)
    const flRise = fl.y1 - fl.y0
    const flMidX = (fl.x0 + fl.x1) * 0.5
    const flMidY = (fl.y0 + fl.y1) * 0.5
    const flMidZ = (fl.z0 + fl.z1) * 0.5
    const yaw = Math.atan2(fdx, fdz)
    const pitch = Math.atan2(flRise, flLen)

    const fg = new THREE.Group()
    fg.position.set(flMidX, flMidY, flMidZ)
    fg.rotation.y = yaw
    root.add(fg)

    // Solid supporting stone substructure down into western ridge
    const subMesh = addPart(fg, boxGeo, masonryStone, 0, -4.5, 0, fl.halfW * 2, 9.0, flLen + 1.5, 0, -pitch, 0, false)
    subMesh.castShadow = false

    const flightSteps = 18
    for (let k = 0; k < flightSteps; k++) {
      const f = (k + 0.5) / flightSteps - 0.5
      addPart(fg, boxGeo, tileDeck, 0, f * flRise - 0.2, f * flLen, fl.halfW * 1.9, 0.52, flLen / flightSteps + 0.25)
    }

    const flHyp = Math.hypot(flLen, flRise)
    for (const side of [-1, 1]) {
      addPart(fg, boxGeo, creamMarble, side * fl.halfW, 0.5, 0, 0.45, 0.95, flHyp, 0, -pitch, 0)
      for (let p = -0.35; p <= 0.36; p += 0.35) {
        addPart(fg, cylGeo, wallRed, side * (fl.halfW - 0.15), p * flRise + 1.9, p * flLen, 0.26, 3.6, 0.26)
      }
    }
    // Iconic red-and-gold covered corridor roof descending west ridge
    addPart(fg, boxGeo, wallRed, 0, 3.85, 0, fl.halfW * 2 + 1.2, 0.38, flHyp + 1.2, 0, -pitch, 0)
    addPart(fg, boxGeo, goldMat, 0, 4.15, 0, 0.8, 0.24, flHyp + 1.3, 0, -pitch, 0)
    addPart(fg, sphGeo, lanternMat, 0, 3.3, 0, 0.36, 0.36, 0.36, 0, 0, 0, false)
  }

  for (const ld of HILL_STAIRS.westLandings) {
    addPart(root, new THREE.CylinderGeometry(ld.r, ld.r + 0.8, 16, 12), masonryStone, ld.x, ld.y - 8.1, ld.z, 1, 1, 1, 0, 0, 0, false)
    addPart(root, new THREE.CylinderGeometry(ld.r, ld.r, 0.35, 12), creamMarble, ld.x, ld.y - 0.1, ld.z, 1, 1, 1, 0, 0, 0, false)
    addPyatthat(ld.x, ld.y, ld.z, ld.r * 1.05, ld.r * 1.05, 3.1, 3, false, true)
  }

  // ------------------------------------------------------------------
  // 4. Summit Su Taung Pyae Pagoda Courtyard, Main Stupa & Prayer Halls (y = 62m)
  // ------------------------------------------------------------------
  const sp = HILL_PLAZAS.summit
  const spW = sp.maxX - sp.minX
  const spD = sp.maxZ - sp.minZ
  const spCx = (sp.minX + sp.maxX) * 0.5
  const spCz = (sp.minZ + sp.maxZ) * 0.5

  addPart(root, boxGeo, masonryStone, spCx, sp.y - 11.2, spCz, spW + 2.4, 22.0, spD + 2.4, 0, 0, 0, false)
  addPart(root, boxGeo, creamMarble, spCx, sp.y - 0.16, spCz, spW, 0.38, spD, 0, 0, 0, false)
  addPart(root, boxGeo, tileDeck, spCx, sp.y - 0.02, spCz, spW - 2.4, 0.1, spD - 2.4, 0, 0, 0, false)

  // Ornate summit battlements leaving stair & balcony openings unobstructed
  for (let px = sp.minX + 2; px <= sp.maxX - 2; px += 4.6) {
    addRailingSegment(px, sp.y, sp.minZ + 0.35, 4.4, 'x', px === sp.minX + 2 || px > sp.maxX - 5)
    if (px < 194.2 || px > 205.8) {
      addRailingSegment(px, sp.y, sp.maxZ - 0.35, 4.4, 'x', px === sp.minX + 2)
    }
  }
  for (let pz = sp.minZ + 2; pz <= sp.maxZ - 2; pz += 4.6) {
    if (Math.abs(pz + 1208) > 4.5) {
      addRailingSegment(sp.minX + 0.35, sp.y, pz, 4.4, 'z', pz > sp.maxZ - 5)
    }
    if (pz < -1217.5 || pz > -1202.5) {
      addRailingSegment(sp.maxX - 0.35, sp.y, pz, 4.4, 'z', false)
    }
  }

  // Central Golden Stupa (Su Taung Pyae Zedi) on multi-tier white & emerald plinth
  const pag = new THREE.Group()
  const pagX = spCx
  const pagZ = spCz - 4.0
  pag.position.set(pagX, sp.y, pagZ)
  root.add(pag)

  addPart(pag, boxGeo, creamMarble, 0, 1.4, 0, 22, 2.8, 22)
  addPart(pag, boxGeo, emeraldTrim, 0, 2.95, 0, 20.6, 0.35, 20.6)
  for (let tier = 0; tier < 3; tier++) {
    const s = 17.6 - tier * 2.9
    addPart(pag, boxGeo, goldMat, 0, 3.8 + tier * 1.35, 0, s, 1.25, s)
  }
  const bell = new THREE.Mesh(stupaLatheGeo, goldMat)
  bell.position.y = 7.4
  bell.castShadow = true
  bell.receiveShadow = true
  pag.add(bell)

  // Golden Crown Hti Umbrella at summit tip (y = 62 + 7.4 + 25 = ~94.4m)
  addPart(pag, cylGeo, goldMat, 0, 33.4, 0, 0.42, 3.0, 0.42)
  addPart(pag, sphGeo, goldMat, 0, 34.8, 0, 0.65, 0.65, 0.65)
  for (const [cx, cz] of [[-9.2, -9.2], [9.2, -9.2], [-9.2, 9.2], [9.2, 9.2]]) {
    addPart(pag, boxGeo, creamMarble, cx, 3.5, cz, 2.8, 1.8, 2.8)
    addPart(pag, coneGeo, goldMat, cx, 6.1, cz, 2.2, 3.6, 2.2)
  }
  if (typeof world.addObstacle === 'function') {
    world.addObstacle(pagX, pagZ, 21.0, 21.0, 0.2, 32.0)
  }

  // Surrounding Burmese Pyatthat Prayer Pavilions (Tazaung) framing the courtyard
  const pavSpecs = [
    [sp.minX + 10.5, sp.minZ + 11.5, 8.6, 8.6, 3.8, 3, true],
    [sp.maxX - 10.5, sp.minZ + 11.5, 8.6, 8.6, 3.8, 3, true],
    [sp.minX + 9.5, sp.maxZ - 8.5, 6.8, 6.8, 3.4, 2, false],
    [sp.maxX - 9.5, sp.maxZ - 8.5, 7.2, 7.2, 3.4, 2, false]
  ]
  for (const [px, pz, sx, sz, wh, tiers, bellTop] of pavSpecs) {
    addPyatthat(px, sp.y, pz, sx, sz, wh, tiers, bellTop, false)
    if (typeof world.addObstacle === 'function') {
      world.addObstacle(px, pz, sx * 0.85, sz * 0.85, 0.2, 9.0)
    }
  }

  // Courtyard glowing floor lanterns
  for (const [lx, lz] of [
    [pagX - 14.5, pagZ + 13], [pagX + 14.5, pagZ + 13],
    [pagX - 14.5, pagZ - 14], [pagX + 14.5, pagZ - 14]
  ]) {
    addPart(root, cylGeo, darkMetal, lx, sp.y + 1.8, lz, 0.18, 3.6, 0.18)
    addPart(root, sphGeo, lanternMat, lx, sp.y + 3.7, lz, 0.5, 0.5, 0.5, 0, 0, 0, false)
  }

  // ------------------------------------------------------------------
  // 5. Cantilevered Eastern Panoramic Viewpoint Balcony (y = 59.5m)
  // ------------------------------------------------------------------
  const bs = HILL_PLAZAS.balconySteps
  const bsSpan = bs.maxX - bs.minX
  const bsSteps = 6
  for (let s = 0; s < bsSteps; s++) {
    const f = (s + 0.5) / bsSteps
    const sy = bs.startY + (bs.endY - bs.startY) * f
    const sx = bs.minX + f * bsSpan
    addPart(root, boxGeo, tileDeck, sx, sy - 0.25, -1210, bsSpan / bsSteps + 0.2, 0.55, bs.maxZ - bs.minZ)
  }

  const bp = HILL_PLAZAS.balcony
  const balDeckGeo = new THREE.CylinderGeometry(bp.radius, bp.radius, 0.55, 16)
  const balDeck = new THREE.Mesh(balDeckGeo, creamMarble)
  balDeck.position.set(bp.x, bp.y - 0.28, bp.z)
  balDeck.castShadow = true
  balDeck.receiveShadow = true
  root.add(balDeck)

  addPart(root, new THREE.CylinderGeometry(bp.radius - 0.6, bp.radius - 0.6, 0.12, 16), tileDeck, bp.x, bp.y - 0.02, bp.z, 1, 1, 1, 0, 0, 0, false)

  // Arched structural masonry support columns down into the rocky eastern cliff
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI * 0.42 + (k / 6) * Math.PI * 0.84
    const cx = bp.x + Math.cos(a) * (bp.radius - 2.2)
    const cz = bp.z + Math.sin(a) * (bp.radius - 2.2)
    addPart(root, cylGeo, creamMarble, cx, bp.y - 12.2, cz, 1.35, 24.0, 1.35)
    addPart(root, coneGeo, goldMat, cx, bp.y + 1.45, cz, 0.65, 0.9, 0.65)
  }
  for (let a = -Math.PI * 0.55; a <= Math.PI * 0.55; a += Math.PI / 10) {
    const rx = bp.x + Math.cos(a) * (bp.radius - 0.45)
    const rz = bp.z + Math.sin(a) * (bp.radius - 0.45)
    addPart(root, boxGeo, creamMarble, rx, bp.y + 0.48, rz, 0.55, 0.96, 0.55)
    addPart(root, boxGeo, wallRed, rx, bp.y + 1.02, rz, 0.68, 0.16, 0.68)
  }

  // Ornate entrance Pyatthat flanking the balcony steps
  for (const sz of [bs.minZ - 1.2, bs.maxZ + 1.2]) {
    addPyatthat(bs.minX + 1.2, sp.y, sz, 3.8, 3.8, 2.8, 2, false)
  }

  // ------------------------------------------------------------------
  // 6. Telecom Mast on NW Secondary Crag (clear of Palace sightline)
  // ------------------------------------------------------------------
  const tk = MANDALAY_HILL_CONFIG.landmarks.telecomPeak
  const tower = new THREE.Group()
  tower.position.set(tk.x, tk.y, tk.z)
  root.add(tower)
  for (let seg = 0; seg < 6; seg++) {
    const sy = seg * 5.8 + 2.9
    const sw = 4.0 - seg * 0.5
    const tMat = seg % 2 === 0 ? wallRed : whitePaint
    addPart(tower, cylGeo, tMat, -sw * 0.4, sy, -sw * 0.4, 0.22, 6.0, 0.22)
    addPart(tower, cylGeo, tMat, sw * 0.4, sy, -sw * 0.4, 0.22, 6.0, 0.22)
    addPart(tower, cylGeo, tMat, -sw * 0.4, sy, sw * 0.4, 0.22, 6.0, 0.22)
    addPart(tower, cylGeo, tMat, sw * 0.4, sy, sw * 0.4, 0.22, 6.0, 0.22)
    addPart(tower, boxGeo, tMat, 0, sy + 2.5, 0, sw * 0.84, 0.2, sw * 0.84)
  }
  addPart(tower, cylGeo, whitePaint, 0, 37.5, 0, 0.16, 5.0, 0.16)
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false })
  const hillBeacon = addPart(tower, sphGeo, beaconMat, 0, 40.3, 0, 0.88, 0.88, 0.88, 0, 0, 0, false)
  state.beacons.push({ mesh: hillBeacon, mat: beaconMat, phase: 1.2, altColor: 0xff3b3b, baseColor: 0x551111 })

  return root
}
