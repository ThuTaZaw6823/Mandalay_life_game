import * as THREE from 'three'

// Mandalay Life V11.6 — High-Detail 3D Studio Aircraft & Rotorcraft Fleet (A1–A5, H1–H5)
// Coordinate convention in vehicle local space: -Z = Nose (Forward), +Z = Tail, +X = Right, +Y = Up, y = 0 = Ground.

const MAT_CACHE = new Map()

function material (hex, opts = {}) {
  const key = `${hex}:${opts.roughness ?? 0.36}:${opts.metalness ?? 0.22}:${opts.emissive ?? 0}:${opts.emissiveIntensity ?? 0}:${opts.opacity ?? 1}:${opts.side ?? 'front'}`
  if (!MAT_CACHE.has(key)) {
    MAT_CACHE.set(
      key,
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: opts.roughness ?? 0.36,
        metalness: opts.metalness ?? 0.22,
        emissive: opts.emissive ?? 0x000000,
        emissiveIntensity: opts.emissiveIntensity ?? 0,
        transparent: (opts.opacity ?? 1) < 1,
        opacity: opts.opacity ?? 1,
        side: opts.side === 'double' ? THREE.DoubleSide : THREE.FrontSide
      })
    )
  }
  return MAT_CACHE.get(key)
}

function grp (parent, pos = [0, 0, 0], name = '') {
  const g = new THREE.Group()
  g.position.set(...pos)
  if (name) g.name = name
  if (parent) parent.add(g)
  return g
}

function addMesh (parent, geo, matOrHex, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], name = '') {
  const m = new THREE.Mesh(geo, typeof matOrHex === 'number' ? material(matOrHex) : matOrHex)
  m.position.set(...pos)
  m.rotation.set(...rot)
  m.scale.set(...scale)
  m.castShadow = true
  m.receiveShadow = true
  if (name) m.name = name
  parent.add(m)
  return m
}

function box (parent, mat, pos, size, rot = [0, 0, 0], name = '') {
  return addMesh(parent, new THREE.BoxGeometry(1, 1, 1), mat, pos, rot, size, name)
}

function cyl (parent, mat, pos, rTop, rBot, len, rot = [0, 0, 0], seg = 20, name = '') {
  return addMesh(parent, new THREE.CylinderGeometry(rTop, rBot, len, seg), mat, pos, rot, [1, 1, 1], name)
}

function ell (parent, mat, pos, radii, rot = [0, 0, 0], seg = 24, name = '') {
  return addMesh(parent, new THREE.SphereGeometry(1, seg, 16), mat, pos, rot, radii, name)
}

function rod (parent, mat, a, b, r = 0.06, name = '') {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const delta = vb.clone().sub(va)
  const len = Math.max(0.01, delta.length())
  const m = cyl(parent, mat, va.add(vb).multiplyScalar(0.5).toArray(), r, r, len, [0, 0, 0], 10, name)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize())
  return m
}

/**
 * Smooth lofted aircraft fuselage from Z cross-section stations:
 * Each station: [z, cy, rx, ryTop, ryBot?, flatBottom?]
 */
function buildLoftedFuselage (parent, matOrHex, stations, radialSegs = 28) {
  const positions = []
  const uvs = []
  const indices = []
  const ringVerts = radialSegs + 1

  for (let s = 0; s < stations.length; s++) {
    const [z, cy, rx, ryTop, ryBot = ryTop, flat = 0] = stations[s]
    const u = s / Math.max(1, stations.length - 1)
    for (let i = 0; i <= radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2
      const cosA = Math.cos(a)
      const sinA = Math.sin(a)
      let x = cosA * rx
      let y = cy + (sinA >= 0 ? sinA * ryTop : sinA * ryBot)
      if (flat > 0 && sinA < 0) {
        const minY = cy - ryBot * (1 - flat)
        if (y < minY) y = minY
      }
      positions.push(x, y, z)
      uvs.push(u, i / radialSegs)
    }
  }

  for (let s = 0; s < stations.length - 1; s++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = s * ringVerts + i
      const b = a + ringVerts
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const matObj = typeof matOrHex === 'number' ? material(matOrHex, { side: 'double' }) : matOrHex
  return addMesh(parent, geo, matObj)
}

/**
 * Extruded swept airfoil wing pair (+X & -X) with dihedral.
 */
function buildSweptWingPair (parent, mat, {
  rootX = 0.7,
  span = 11.5,
  rootLE = -2.2,
  rootTE = 1.6,
  tipLE = 2.0,
  tipTE = 3.2,
  thickness = 0.24,
  y = 1.4,
  dihedral = 0.055,
  wingletH = 0,
  wingletMat = null,
  singleSide = false
}) {
  const shape = new THREE.Shape()
  shape.moveTo(rootX, -rootLE)
  shape.lineTo(span, -tipLE)
  shape.lineTo(span, -tipTE)
  shape.lineTo(rootX, -rootTE)
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.36,
    bevelSize: 0.08,
    bevelSegments: 2
  })
  geo.rotateX(-Math.PI / 2)

  const right = new THREE.Mesh(geo, mat)
  right.position.set(0, y, 0)
  right.rotation.z = dihedral
  right.castShadow = true
  right.receiveShadow = true
  parent.add(right)

  let left = null
  if (!singleSide) {
    left = right.clone()
    left.scale.x = -1
    left.rotation.z = -dihedral
    parent.add(left)
  }

  if (wingletH > 0) {
    const tipY = y + Math.sin(dihedral) * span
    const tipMidZ = (tipLE + tipTE) * 0.5
    const tipChord = Math.max(0.45, Math.abs(tipTE - tipLE) * 0.82)
    for (const s of (singleSide ? [1] : [-1, 1])) {
      box(
        parent,
        wingletMat || mat,
        [s * (span + 0.05), tipY + wingletH * 0.45, tipMidZ + 0.12],
        [0.14, wingletH, tipChord],
        [-0.38, 0, s * -0.22]
      )
    }
  }
  return { right, left }
}

/**
 * Swept vertical stabilizer fin + rudder along YZ plane.
 */
function buildVerticalFin (parent, mat, {
  baseZ = 8.5,
  baseY = 2.2,
  rootChord = 3.8,
  tipChord = 1.6,
  height = 4.2,
  sweep = 2.4,
  thickness = 0.24
}) {
  const shape = new THREE.Shape()
  shape.moveTo(-baseZ, 0)
  shape.lineTo(-(baseZ + sweep), height)
  shape.lineTo(-(baseZ + sweep + tipChord), height)
  shape.lineTo(-(baseZ + rootChord), 0)
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.3,
    bevelSize: 0.05,
    bevelSegments: 2
  })
  geo.rotateY(Math.PI / 2)
  const m = addMesh(parent, geo, mat, [-thickness * 0.5, baseY, 0])
  return m
}

function addCanvasDecal (parent, drawFn, width, height, pos, rot, texW = 512, texH = 256) {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = texW
  c.height = texH
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, texW, texH)
  drawFn(ctx, texW, texH)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const matObj = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.06,
    roughness: 0.35,
    metalness: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false
  })
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), matObj)
  m.position.set(...pos)
  m.rotation.set(...rot)
  parent.add(m)
  return m
}

function makeTireWheel (parent, pos, radius = 0.42, width = 0.26, tireMat, rimMat) {
  const w = grp(parent, pos)
  cyl(w, tireMat, [0, 0, 0], radius, radius, width, [0, 0, Math.PI / 2], 18)
  cyl(w, rimMat, [0, 0, 0], radius * 0.55, radius * 0.55, width * 1.06, [0, 0, Math.PI / 2], 14)
  cyl(w, material(0x262d36, { metalness: 0.5 }), [0, 0, 0], radius * 0.22, radius * 0.22, width * 1.12, [0, 0, Math.PI / 2], 10)
  return w
}

function buildTricycleGear (parent, {
  noseZ, noseAttachY, noseWheelR = 0.32,
  mainX, mainZ, mainAttachY, mainWheelR = 0.45,
  twinWheels = true,
  wheelFairings = false,
  fairingColor = 0xf8fafc,
  fairingTrim = 0xb91c1c
}) {
  const strutMat = material(0xb8c4cf, { roughness: 0.25, metalness: 0.72 })
  const tireMat = material(0x181c22, { roughness: 0.85, metalness: 0.05 })
  const rimMat = material(0xd8e0e8, { roughness: 0.25, metalness: 0.75 })

  const nose = grp(parent, [0, 0, 0], 'landing_gear_nose')
  rod(nose, strutMat, [0, noseAttachY, noseZ + 0.15], [0, noseWheelR, noseZ], 0.09)
  rod(nose, strutMat, [0, noseAttachY - 0.2, noseZ - 0.35], [0, noseWheelR + 0.25, noseZ], 0.045)
  if (twinWheels && !wheelFairings) {
    makeTireWheel(nose, [-0.16, noseWheelR, noseZ], noseWheelR, 0.18, tireMat, rimMat)
    makeTireWheel(nose, [0.16, noseWheelR, noseZ], noseWheelR, 0.18, tireMat, rimMat)
  } else {
    makeTireWheel(nose, [0, noseWheelR, noseZ], noseWheelR, 0.22, tireMat, rimMat)
    if (wheelFairings) {
      ell(nose, material(fairingColor), [0, noseWheelR + 0.08, noseZ + 0.08], [0.22, noseWheelR * 0.92, noseWheelR * 1.95])
      box(nose, material(fairingTrim), [0, noseWheelR + 0.08, noseZ + 0.08], [0.46, 0.09, noseWheelR * 2.1])
    }
  }

  for (const [side, key] of [[-1, 'landing_gear_left'], [1, 'landing_gear_right']]) {
    const g = grp(parent, [0, 0, 0], key)
    rod(g, strutMat, [side * mainX, mainAttachY, mainZ], [side * mainX, mainWheelR, mainZ], 0.12)
    rod(g, strutMat, [side * (mainX * 0.7), mainAttachY - 0.1, mainZ - 0.35], [side * mainX, mainWheelR + 0.3, mainZ], 0.065)
    if (twinWheels && !wheelFairings) {
      makeTireWheel(g, [side * (mainX - 0.22), mainWheelR, mainZ], mainWheelR, 0.22, tireMat, rimMat)
      makeTireWheel(g, [side * (mainX + 0.22), mainWheelR, mainZ], mainWheelR, 0.22, tireMat, rimMat)
    } else {
      makeTireWheel(g, [side * mainX, mainWheelR, mainZ], mainWheelR, 0.26, tireMat, rimMat)
      if (wheelFairings) {
        ell(g, material(fairingColor), [side * mainX, mainWheelR + 0.08, mainZ + 0.08], [0.25, mainWheelR * 0.95, mainWheelR * 2.05])
        box(g, material(fairingTrim), [side * mainX, mainWheelR + 0.08, mainZ + 0.08], [0.52, 0.10, mainWheelR * 2.2])
      }
    }
  }
}

/**
 * Jet turbofan nacelle whose fan spins via child.rotation.y cleanly inside a 90° rotated mount.
 */
function buildTurbofanPod (parent, pos, scale = 1, fanName = 'fan_1', cowlColor = 0xf4f7fa, ringColor = 0xdbe3eb) {
  const pod = grp(parent, pos)
  const cowlMat = material(cowlColor, { roughness: 0.28, metalness: 0.25 })
  const chromeMat = material(ringColor, { roughness: 0.16, metalness: 0.88 })
  const throatMat = material(0x161d24, { roughness: 0.55, metalness: 0.35 })

  // Outer aerodynamic barrel
  cyl(pod, cowlMat, [0, 0, 0], 0.72 * scale, 0.80 * scale, 2.5 * scale, [Math.PI / 2, 0, 0], 24)
  cyl(pod, material(0x2a333d, { roughness: 0.35, metalness: 0.65 }), [0, 0, 1.38 * scale], 0.54 * scale, 0.72 * scale, 0.45 * scale, [Math.PI / 2, 0, 0], 20)
  // Chrome intake lip
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.70 * scale, 0.085 * scale, 12, 26), chromeMat)
  lip.position.set(0, 0, -1.24 * scale)
  pod.add(lip)
  // Dark intake interior & fan hub
  cyl(pod, throatMat, [0, 0, -0.78 * scale], 0.66 * scale, 0.66 * scale, 0.9 * scale, [Math.PI / 2, 0, 0], 20)

  // Rotate mount +90deg on X so spinning fan.rotation.y turns around world -Z thrust axis!
  const fanMount = grp(pod, [0, 0, -1.04 * scale])
  fanMount.rotation.x = Math.PI / 2
  const fan = grp(fanMount, [0, 0, 0], fanName)
  cyl(fan, chromeMat, [0, 0, 0], 0.18 * scale, 0.22 * scale, 0.22 * scale, [0, 0, 0], 12)
  const bladeMat = material(0x64748b, { roughness: 0.3, metalness: 0.8 })
  for (let b = 0; b < 8; b++) {
    const arm = grp(fan)
    arm.rotation.y = (b * Math.PI * 2) / 8
    box(arm, bladeMat, [0.36 * scale, 0, 0], [0.56 * scale, 0.04 * scale, 0.13 * scale], [0.32, 0, 0])
  }
  return pod
}

function buildMultiBladeProp (parent, pos, blades = 6, radius = 1.65, name = 'propeller_left', tipColor = 0xfacc15, hubColor = 0xe2e8f0) {
  const p = grp(parent, pos, name)
  cyl(p, material(hubColor, { roughness: 0.25, metalness: 0.45 }), [0, 0, -0.18], 0.06, 0.26, 0.56, [-Math.PI / 2, 0, 0], 16)
  const bladeMat = material(0x1f242b, { roughness: 0.38, metalness: 0.25 })
  const tipMat = material(tipColor, { roughness: 0.35 })
  for (let i = 0; i < blades; i++) {
    const arm = grp(p)
    arm.rotation.z = (i * Math.PI * 2) / blades
    box(arm, bladeMat, [0, radius * 0.52, -0.02], [0.16, radius * 0.88, 0.04], [0, 0.22, 0])
    box(arm, tipMat, [0, radius * 0.94, -0.02], [0.165, radius * 0.14, 0.044], [0, 0.22, 0])
  }
  return p
}

function buildLandingSkids (parent, { halfW = 1.35, minZ = -2.8, maxZ = 2.6, topY = 0.72, color = 0x1e252e, glowNose = false }) {
  const skidMat = material(color, { roughness: 0.35, metalness: 0.55 })
  for (const s of [-1, 1]) {
    const sx = s * halfW
    rod(parent, skidMat, [sx, 0.06, minZ + 0.3], [sx, 0.06, maxZ], 0.065)
    rod(parent, skidMat, [sx, 0.06, minZ + 0.3], [sx, 0.38, minZ - 0.32], 0.06)
    rod(parent, skidMat, [sx * 0.68, topY, minZ + 1.15], [sx, 0.06, minZ + 1.2], 0.055)
    rod(parent, skidMat, [sx * 0.68, topY, maxZ - 1.15], [sx, 0.06, maxZ - 1.1], 0.055)
  }
  if (glowNose) {
    rod(parent, material(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 0.9 }), [-halfW * 0.96, 0.32, minZ - 0.26], [halfW * 0.96, 0.32, minZ - 0.26], 0.045)
  }
}

function buildHeliMainRotor (parent, pos, bladeCount = 4, radius = 5.6, color = 0x262c34, tipColor = 0xeab308) {
  const mastY = pos[1]
  cyl(parent, material(0x475569, { metalness: 0.6 }), [pos[0], mastY - 0.25, pos[2]], 0.16, 0.20, 0.55)
  const hub = grp(parent, pos, 'rotor_main')
  cyl(hub, material(0x1e242c, { metalness: 0.4 }), [0, 0.05, 0], 0.42, 0.46, 0.22)
  ell(hub, material(0x334155), [0, 0.16, 0], [0.36, 0.12, 0.36])
  const bMat = material(color, { roughness: 0.4, metalness: 0.25 })
  const tMat = material(tipColor, { roughness: 0.35 })
  for (let i = 0; i < bladeCount; i++) {
    const arm = grp(hub)
    arm.rotation.y = (i * Math.PI * 2) / bladeCount
    box(arm, bMat, [radius * 0.51, 0.04, 0], [radius * 0.92, 0.045, 0.34])
    box(arm, tMat, [radius * 0.94, 0.042, 0], [radius * 0.10, 0.05, 0.34])
  }
  return hub
}

function buildExposedTailRotor (parent, pos, blades = 4, radius = 1.05, side = -1) {
  const tr = grp(parent, pos, 'rotor_tail')
  cyl(tr, material(0x334155), [side * -0.1, 0, 0], 0.12, 0.12, 0.26, [0, 0, Math.PI / 2])
  const bMat = material(0x1f252d, { roughness: 0.45 })
  const tMat = material(0xfacc15, { roughness: 0.4 })
  for (let i = 0; i < blades; i++) {
    const arm = grp(tr)
    arm.rotation.x = (i * Math.PI * 2) / blades
    box(arm, bMat, [0, radius * 0.52, 0], [0.035, radius * 0.92, 0.14])
    box(arm, tMat, [0, radius * 0.94, 0], [0.038, radius * 0.14, 0.14])
  }
  return tr
}

function drawPagodaCrest (ctx, w, h, gold = '#f5c747', outline = '#0d2240') {
  ctx.save()
  ctx.translate(w * 0.52, h * 0.52)
  ctx.scale(Math.min(w, h) / 140, Math.min(w, h) / 140)
  ctx.fillStyle = gold
  ctx.strokeStyle = outline
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(0, -54)
  ctx.lineTo(10, -24)
  ctx.lineTo(22, -16)
  ctx.lineTo(18, -4)
  ctx.lineTo(34, 6)
  ctx.lineTo(28, 22)
  ctx.lineTo(46, 36)
  ctx.lineTo(-46, 36)
  ctx.lineTo(-28, 22)
  ctx.lineTo(-34, 6)
  ctx.lineTo(-18, -4)
  ctx.lineTo(-22, -16)
  ctx.lineTo(-10, -24)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// ============================================================================
// A1 — MANDALAY SKYLINE AIRLINER (White + Royal Blue Tail + Gold Ribbon)
// ============================================================================
export function createSkylineAirliner (parent = null) {
  const g = grp(parent)
  const white = material(0xf7f9fc, { roughness: 0.25, metalness: 0.18 })
  const royalBlue = material(0x0c559e, { roughness: 0.28, metalness: 0.25 })
  const gold = material(0xe0ae38, { roughness: 0.3, metalness: 0.55 })
  const silver = material(0xd2dbe4, { roughness: 0.28, metalness: 0.5 })
  const glass = material(0x142230, { roughness: 0.08, metalness: 0.85 })

  buildLoftedFuselage(g, white, [
    [-14.1, 2.38, 0.04, 0.04, 0.04],
    [-13.8, 2.40, 0.46, 0.42, 0.38],
    [-13.2, 2.52, 0.95, 0.86, 0.72],
    [-12.1, 2.74, 1.48, 1.38, 1.08],
    [-10.4, 2.94, 1.76, 1.66, 1.38],
    [-8.0, 2.98, 1.82, 1.74, 1.50],
    [5.8, 2.98, 1.82, 1.74, 1.50],
    [9.4, 3.06, 1.52, 1.44, 1.15],
    [12.4, 3.22, 0.88, 0.84, 0.58],
    [14.2, 3.42, 0.22, 0.22, 0.16],
    [14.4, 3.45, 0.04, 0.04, 0.04]
  ])

  // Signature belly blue + swept gold & sky-blue ribbon decals along sides
  ell(g, royalBlue, [0, 1.86, 2.0], [1.74, 0.65, 9.2])
  buildLoftedFuselage(g, royalBlue, [
    [6.6, 3.00, 1.80, 1.71, 1.48],
    [9.4, 3.06, 1.53, 1.45, 1.16],
    [12.4, 3.22, 0.89, 0.85, 0.59],
    [14.2, 3.42, 0.23, 0.23, 0.17]
  ], 24)

  // Swept wing fairing
  ell(g, silver, [0, 1.75, -0.4], [1.96, 0.62, 4.1])

  // Cockpit wrap windshield panes
  for (const s of [-1, 1]) {
    box(g, glass, [s * 0.52, 3.68, -12.35], [0.88, 0.54, 0.08], [-0.42, s * -0.48, 0])
    box(g, glass, [s * 1.18, 3.55, -11.55], [0.08, 0.44, 0.88], [0, s * -0.22, 0])
    // Passenger window line
    for (let wz = -9.6; wz <= 6.2; wz += 0.58) {
      box(g, glass, [s * 1.80, 3.18, wz], [0.05, 0.26, 0.20])
    }
    // Swept gold & blue ribbon curves along fuselage
    addCanvasDecal(g, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, h, w, 0)
      grad.addColorStop(0, '#0c559e')
      grad.addColorStop(0.55, '#1e88e5')
      grad.addColorStop(1, '#f4c542')
      ctx.strokeStyle = grad
      ctx.lineWidth = 42
      ctx.beginPath()
      ctx.moveTo(0, h * 0.85)
      ctx.bezierCurveTo(w * 0.45, h * 0.82, w * 0.72, h * 0.35, w, h * 0.12)
      ctx.stroke()
      ctx.strokeStyle = '#e0ae38'
      ctx.lineWidth = 22
      ctx.beginPath()
      ctx.moveTo(0, h * 0.72)
      ctx.bezierCurveTo(w * 0.45, h * 0.68, w * 0.72, h * 0.25, w, h * 0.04)
      ctx.stroke()
    }, 10.5, 2.6, [s * 1.83, 2.72, 4.2], [0, s * Math.PI / 2, 0], 512, 160)
  }

  // Swept low wings + upturned sharklet winglets
  buildSweptWingPair(g, silver, {
    rootX: 1.5,
    span: 13.0,
    rootLE: -2.8,
    rootTE: 1.6,
    tipLE: 2.3,
    tipTE: 3.4,
    thickness: 0.26,
    y: 1.75,
    dihedral: 0.06,
    wingletH: 1.35,
    wingletMat: royalBlue
  })

  // Two high-bypass under-wing turbofan engines
  for (const [idx, s] of [[-1, 1], [1, 2]]) {
    const ex = idx * 4.9
    rod(g, silver, [ex, 2.0, -0.7], [ex, 1.55, -1.35], 0.18)
    buildTurbofanPod(g, [ex, 1.25, -2.15], 1.12, `fan_${s}`, 0xf8fafc, 0xd8e2ec)
  }

  // Horizontal stabilizers & Tall Royal-Blue Tail Fin with Golden Pagoda Crest
  buildSweptWingPair(g, silver, {
    rootX: 0.45,
    span: 4.9,
    rootLE: 10.6,
    rootTE: 12.6,
    tipLE: 12.4,
    tipTE: 13.4,
    thickness: 0.14,
    y: 3.5,
    dihedral: 0.07
  })
  buildVerticalFin(g, royalBlue, {
    baseZ: 9.2,
    baseY: 3.6,
    rootChord: 4.5,
    tipChord: 1.85,
    height: 4.5,
    sweep: 2.8,
    thickness: 0.24
  })
  for (const s of [-1, 1]) {
    addCanvasDecal(g, (ctx, w, h) => drawPagodaCrest(ctx, w, h, '#f6c944', '#083363'),
      2.2, 2.2, [s * 0.16, 6.0, 12.1], [0, s * Math.PI / 2, 0], 256, 256)
  }

  buildTricycleGear(g, {
    noseZ: -11.2, noseAttachY: 2.05, noseWheelR: 0.34,
    mainX: 2.15, mainZ: 0.85, mainAttachY: 1.85, mainWheelR: 0.50,
    twinWheels: true
  })

  return { g, prop: null, propellers: [], rotor: null, tail: null, secondaryRotor: null, spinners: [] }
}

// ============================================================================
// A2 — MANDALAY EXECUTIVE BUSINESS JET (Silver/Champagne + T-Tail + Rear Pods)
// ============================================================================
export function createExecutiveJet (parent = null) {
  const g = grp(parent)
  const pearlSilver = material(0xeef1f5, { roughness: 0.2, metalness: 0.42 })
  const champagne = material(0xd7cfbe, { roughness: 0.24, metalness: 0.48 })
  const charcoal = material(0x28303b, { roughness: 0.35, metalness: 0.35 })
  const goldTrim = material(0xc69c46, { roughness: 0.28, metalness: 0.6 })
  const glass = material(0x111c28, { roughness: 0.07, metalness: 0.88 })

  buildLoftedFuselage(g, pearlSilver, [
    [-11.1, 1.72, 0.03, 0.03, 0.03],
    [-10.5, 1.78, 0.46, 0.40, 0.34],
    [-9.5, 1.98, 0.86, 0.82, 0.62],
    [-7.8, 2.18, 1.15, 1.12, 0.92],
    [-5.5, 2.24, 1.24, 1.22, 1.05],
    [3.8, 2.24, 1.24, 1.22, 1.05],
    [6.8, 2.34, 0.98, 0.98, 0.72],
    [9.6, 2.52, 0.45, 0.48, 0.30],
    [11.0, 2.66, 0.14, 0.16, 0.10]
  ])

  // Lower metallic champagne belly & pinstripe
  ell(g, champagne, [0, 1.48, 0.6], [1.14, 0.44, 7.6])

  // Sleek Gulfstream oval windows (5 per side) & dark cockpit visor
  for (const s of [-1, 1]) {
    box(g, glass, [s * 0.40, 2.74, -8.85], [0.76, 0.46, 0.08], [-0.46, s * -0.45, 0])
    box(g, glass, [s * 0.88, 2.62, -8.08], [0.07, 0.38, 0.74], [0, s * -0.22, 0])
    for (let i = 0; i < 5; i++) {
      const wz = -5.6 + i * 1.45
      ell(g, glass, [s * 1.23, 2.40, wz], [0.04, 0.25, 0.32])
    }
    box(g, charcoal, [s * 1.24, 2.02, -0.4], [0.03, 0.12, 12.6])
    box(g, goldTrim, [s * 1.24, 1.90, -0.4], [0.03, 0.07, 12.6])
  }

  // Low swept supercritical wings with upturned winglets
  buildSweptWingPair(g, pearlSilver, {
    rootX: 0.95,
    span: 9.6,
    rootLE: -2.0,
    rootTE: 1.5,
    tipLE: 1.8,
    tipTE: 2.75,
    thickness: 0.18,
    y: 1.32,
    dihedral: 0.075,
    wingletH: 1.15,
    wingletMat: champagne
  })

  // Rear fuselage-mounted twin jet engines
  for (const [idx, s] of [[-1, 1], [1, 2]]) {
    const ex = idx * 1.85
    box(g, champagne, [idx * 1.25, 2.46, 5.2], [1.0, 0.22, 1.6])
    buildTurbofanPod(g, [ex, 2.52, 5.05], 0.76, `fan_${s}`, 0x38414e, 0xe2e8f0)
  }

  // Swept Charcoal T-Tail + Golden Pagoda Crest + High Horizontal Tailplane
  buildVerticalFin(g, charcoal, {
    baseZ: 6.4,
    baseY: 2.6,
    rootChord: 3.4,
    tipChord: 1.65,
    height: 3.25,
    sweep: 2.6,
    thickness: 0.18
  })
  buildSweptWingPair(g, pearlSilver, {
    rootX: 0.1,
    span: 3.7,
    rootLE: 9.0,
    rootTE: 10.6,
    tipLE: 10.35,
    tipTE: 11.2,
    thickness: 0.12,
    y: 5.82,
    dihedral: 0.01
  })
  for (const s of [-1, 1]) {
    addCanvasDecal(g, (ctx, w, h) => drawPagodaCrest(ctx, w, h, '#d7ad4f', '#1c2430'),
      1.6, 1.6, [s * 0.13, 4.35, 9.2], [0, s * Math.PI / 2, 0], 256, 256)
  }

  buildTricycleGear(g, {
    noseZ: -8.6, noseAttachY: 1.6, noseWheelR: 0.26,
    mainX: 1.55, mainZ: 0.5, mainAttachY: 1.38, mainWheelR: 0.36,
    twinWheels: true
  })

  return { g, prop: null, propellers: [], rotor: null, tail: null, secondaryRotor: null, spinners: [] }
}

// ============================================================================
// A3 — MANDALAY REGIONAL TURBOPROP (High Wing + 2x 6-Blade Props + Blue Belly)
// ============================================================================
export function createRegionalTurboprop (parent = null) {
  const g = grp(parent)
  const white = material(0xf7f9fc, { roughness: 0.28, metalness: 0.15 })
  const oceanBlue = material(0x1266b0, { roughness: 0.32, metalness: 0.2 })
  const lightBlue = material(0x38bdf8, { roughness: 0.35 })
  const darkMetal = material(0x28323e, { roughness: 0.45, metalness: 0.5 })
  const glass = material(0x162430, { roughness: 0.1, metalness: 0.85 })

  buildLoftedFuselage(g, white, [
    [-10.8, 1.65, 0.05, 0.05, 0.05],
    [-10.2, 1.75, 0.58, 0.50, 0.42],
    [-9.2, 2.02, 1.05, 0.92, 0.72, 0.12],
    [-7.6, 2.32, 1.34, 1.24, 0.98, 0.22],
    [-5.2, 2.40, 1.44, 1.32, 1.08, 0.26],
    [3.8, 2.40, 1.44, 1.32, 1.08, 0.26],
    [6.8, 2.55, 1.15, 1.08, 0.78, 0.15],
    [9.4, 2.75, 0.56, 0.58, 0.36],
    [10.8, 2.95, 0.16, 0.20, 0.12]
  ])

  // Royal-blue lower belly & gear sponson fairing
  ell(g, oceanBlue, [0, 1.42, 0.2], [1.46, 0.55, 7.8])
  ell(g, oceanBlue, [0, 1.32, 0.4], [1.72, 0.46, 2.6])
  for (const s of [-1, 1]) {
    // Stepped cockpit windshield + row of rectangular commuter windows
    box(g, glass, [s * 0.46, 2.98, -8.45], [0.88, 0.48, 0.08], [-0.48, s * -0.42, 0])
    box(g, glass, [s * 1.04, 2.86, -7.6], [0.07, 0.42, 0.85], [0, s * -0.2, 0])
    for (let wz = -5.6; wz <= 3.6; wz += 0.84) {
      box(g, glass, [s * 1.43, 2.58, wz], [0.05, 0.38, 0.36])
    }
    box(g, lightBlue, [s * 1.45, 2.00, 1.2], [0.03, 0.10, 10.6])
  }

  // High-mounted straight tapered commuter wing
  buildSweptWingPair(g, white, {
    rootX: 0.4,
    span: 11.4,
    rootLE: -1.8,
    rootTE: 1.05,
    tipLE: -0.75,
    tipTE: 0.65,
    thickness: 0.22,
    y: 3.55,
    dihedral: 0.015
  })

  // Twin wing-mounted turboprop nacelles with 6-blade propellers
  const propellers = []
  for (const [side, propName] of [[-1, 'propeller_left'], [1, 'propeller_right']]) {
    const nx = side * 3.85
    cyl(g, white, [nx, 3.30, -0.65], 0.46, 0.54, 3.2, [Math.PI / 2, 0, 0], 18)
    box(g, oceanBlue, [nx, 2.96, -0.45], [0.85, 0.22, 2.8])
    cyl(g, darkMetal, [nx, 3.05, -2.0], 0.26, 0.26, 0.35, [Math.PI / 2, 0, 0])
    propellers.push(buildMultiBladeProp(g, [nx, 3.30, -2.35], 6, 1.45, propName, 0xfacc15, 0x262f3a))
  }

  // Blue T-tail fin & high stabilizer
  buildVerticalFin(g, oceanBlue, {
    baseZ: 7.4,
    baseY: 3.0,
    rootChord: 3.3,
    tipChord: 1.6,
    height: 3.4,
    sweep: 1.9,
    thickness: 0.22
  })
  buildSweptWingPair(g, white, {
    rootX: 0.1,
    span: 3.8,
    rootLE: 9.2,
    rootTE: 10.7,
    tipLE: 9.75,
    tipTE: 10.85,
    thickness: 0.13,
    y: 6.38,
    dihedral: 0.01
  })

  buildTricycleGear(g, {
    noseZ: -8.0, noseAttachY: 1.55, noseWheelR: 0.30,
    mainX: 1.52, mainZ: 0.5, mainAttachY: 1.35, mainWheelR: 0.44,
    twinWheels: true
  })

  return { g, prop: null, propellers, rotor: null, tail: null, secondaryRotor: null, spinners: [] }
}

// ============================================================================
// A4 — IRRAWADDY HEAVY CARGO (Matte Grey C-17 + High Anhedral Wings + 4 Jets)
// ============================================================================
export function createHeavyCargoJet (parent = null) {
  const g = grp(parent)
  const tacGrey = material(0x7a8590, { roughness: 0.62, metalness: 0.24 })
  const darkGrey = material(0x56606b, { roughness: 0.65, metalness: 0.28 })
  const glass = material(0x16202a, { roughness: 0.14, metalness: 0.78 })

  buildLoftedFuselage(g, tacGrey, [
    [-15.2, 2.75, 0.06, 0.06, 0.06],
    [-14.5, 2.85, 0.78, 0.74, 0.66],
    [-13.0, 3.25, 1.58, 1.48, 1.24],
    [-10.4, 3.65, 2.28, 2.20, 1.84, 0.18],
    [-6.5, 3.82, 2.52, 2.52, 2.08, 0.24],
    [4.5, 3.82, 2.52, 2.52, 2.08, 0.24],
    [8.8, 4.15, 1.98, 2.05, 1.32, 0.14],
    [12.6, 4.72, 1.15, 1.25, 0.68],
    [15.2, 5.15, 0.28, 0.35, 0.18]
  ])

  // Dorsal wing-box fairing + twin side main landing-gear sponsons
  ell(g, tacGrey, [0, 5.8, -0.5], [2.4, 0.95, 5.2])
  for (const s of [-1, 1]) {
    box(g, glass, [s * 0.76, 4.72, -12.65], [1.28, 0.68, 0.09], [-0.45, s * -0.45, 0])
    box(g, glass, [s * 1.65, 4.55, -11.4], [0.09, 0.56, 1.2], [0, s * -0.25, 0])
    // Gear sponsons
    ell(g, tacGrey, [s * 2.48, 2.15, 0.45], [0.68, 0.92, 3.8])
  }

  // High anhedral swept wings with winglets
  buildSweptWingPair(g, tacGrey, {
    rootX: 1.8,
    span: 16.5,
    rootLE: -3.6,
    rootTE: 1.8,
    tipLE: 2.5,
    tipTE: 4.3,
    thickness: 0.32,
    y: 5.9,
    dihedral: -0.055,
    wingletH: 1.75,
    wingletMat: tacGrey
  })

  // Four under-wing grey turbofan jet pods
  const podCoords = [
    [-5.6, 4.55, -1.9, 'fan_1'],
    [-10.2, 4.25, -0.35, 'fan_2'],
    [5.6, 4.55, -1.9, 'fan_3'],
    [10.2, 4.25, -0.35, 'fan_4']
  ]
  for (const [ex, ey, ez, fn] of podCoords) {
    rod(g, darkGrey, [ex, ey + 0.85, ez + 1.0], [ex, ey + 0.35, ez + 0.4], 0.22)
    buildTurbofanPod(g, [ex, ey, ez], 1.10, fn, 0x707b86, 0x94a3b8)
  }

  // Massive C-17 T-tail + high horizontal tailplane
  buildVerticalFin(g, tacGrey, {
    baseZ: 9.6,
    baseY: 4.8,
    rootChord: 5.2,
    tipChord: 2.8,
    height: 5.2,
    sweep: 3.4,
    thickness: 0.34
  })
  buildSweptWingPair(g, tacGrey, {
    rootX: 0.15,
    span: 6.2,
    rootLE: 12.8,
    rootTE: 15.2,
    tipLE: 14.5,
    tipTE: 15.9,
    thickness: 0.20,
    y: 9.95,
    dihedral: 0.01
  })

  // Heavy multi-wheel landing gear
  const tireMat = material(0x161a20, { roughness: 0.88 })
  const rimMat = material(0x94a3b8, { roughness: 0.35, metalness: 0.65 })
  const strutMat = material(0x64748b, { metalness: 0.7 })
  const nose = grp(g, [0, 0, 0], 'landing_gear_nose')
  rod(nose, strutMat, [0, 2.3, -11.6], [0, 0.38, -11.8], 0.12)
  makeTireWheel(nose, [-0.22, 0.38, -11.8], 0.38, 0.24, tireMat, rimMat)
  makeTireWheel(nose, [0.22, 0.38, -11.8], 0.38, 0.24, tireMat, rimMat)
  for (const [side, key] of [[-1, 'landing_gear_left'], [1, 'landing_gear_right']]) {
    const bogie = grp(g, [0, 0, 0], key)
    rod(bogie, strutMat, [side * 2.48, 1.65, 0.4], [side * 2.58, 0.44, 0.4], 0.16)
    for (const gz of [-0.65, 0.40, 1.45]) {
      makeTireWheel(bogie, [side * 2.36, 0.44, gz], 0.44, 0.26, tireMat, rimMat)
      makeTireWheel(bogie, [side * 2.82, 0.44, gz], 0.44, 0.26, tireMat, rimMat)
    }
  }

  return { g, prop: null, propellers: [], rotor: null, tail: null, secondaryRotor: null, spinners: [] }
}

// ============================================================================
// A5 — MANDALAY LIGHT TRAINER (Cessna 172: White + Sky-Blue Cowling + Crimson Stripes)
// ============================================================================
export function createCessnaTrainer (parent = null) {
  const g = grp(parent)
  const white = material(0xfafafa, { roughness: 0.24, metalness: 0.14 })
  const skyBlue = material(0x7cb4dc, { roughness: 0.22, metalness: 0.32 })
  const crimson = material(0x9e1c2c, { roughness: 0.32, metalness: 0.22 })
  const glass = material(0x162430, { roughness: 0.08, metalness: 0.85 })
  const strutMat = material(0xe2e8f0, { roughness: 0.3, metalness: 0.4 })

  buildLoftedFuselage(g, white, [
    [-5.85, 1.56, 0.25, 0.24, 0.24],
    [-5.10, 1.56, 0.62, 0.48, 0.44],
    [-3.70, 1.56, 0.82, 0.62, 0.56, 0.2],
    [-2.40, 1.72, 0.88, 0.92, 0.68, 0.25],
    [-0.20, 1.72, 0.86, 0.92, 0.66, 0.25],
    [2.10, 1.76, 0.54, 0.58, 0.42],
    [4.40, 1.82, 0.24, 0.32, 0.22],
    [5.85, 1.88, 0.08, 0.12, 0.08]
  ])

  // Sky-blue metallic nose cowling & crimson pinstripe along fuselage
  ell(g, skyBlue, [0, 1.88, -4.45], [0.74, 0.24, 1.25])
  for (const s of [-1, 1]) {
    box(g, crimson, [s * 0.85, 1.56, -1.2], [0.04, 0.12, 7.6], [0, s * 0.06, 0])
    box(g, crimson, [s * 0.62, 1.66, 3.0], [0.04, 0.09, 4.4], [0, s * 0.09, 0])
    // Side cabin windows
    box(g, glass, [s * 0.84, 2.18, -1.2], [0.06, 0.50, 1.95])
    box(g, glass, [s * 0.72, 2.16, 0.55], [0.06, 0.44, 1.05], [0, s * 0.12, 0])
  }
  // Sloped windshield
  box(g, glass, [0, 2.28, -2.65], [1.46, 0.62, 1.15], [-0.58, 0, 0])

  // High straight wing + red wingtips + wing lift struts
  buildSweptWingPair(g, white, {
    rootX: 0.2,
    span: 6.9,
    rootLE: -2.05,
    rootTE: -0.05,
    tipLE: -1.75,
    tipTE: -0.35,
    thickness: 0.16,
    y: 2.66,
    dihedral: 0.03
  })
  for (const s of [-1, 1]) {
    ell(g, crimson, [s * 6.95, 2.86, -1.05], [0.24, 0.12, 0.75])
    rod(g, strutMat, [s * 0.82, 1.12, -1.05], [s * 3.7, 2.68, -1.05], 0.045)
  }

  // Horizontal stabilizer & vertical fin with crimson top
  buildSweptWingPair(g, white, {
    rootX: 0.1,
    span: 2.25,
    rootLE: 4.5,
    rootTE: 5.55,
    tipLE: 4.75,
    tipTE: 5.55,
    thickness: 0.10,
    y: 1.92,
    dihedral: 0.0
  })
  buildVerticalFin(g, white, {
    baseZ: 3.8,
    baseY: 1.9,
    rootChord: 2.1,
    tipChord: 0.95,
    height: 1.85,
    sweep: 1.05,
    thickness: 0.14
  })
  box(g, crimson, [0, 3.68, 5.25], [0.16, 0.24, 1.02])

  const prop = buildMultiBladeProp(g, [0, 1.56, -6.02], 2, 1.12, 'propeller_front', 0xdc2626, 0xd8e0e8)

  buildTricycleGear(g, {
    noseZ: -4.85, noseAttachY: 1.25, noseWheelR: 0.22,
    mainX: 1.25, mainZ: -0.65, mainAttachY: 1.15, mainWheelR: 0.28,
    twinWheels: false,
    wheelFairings: true,
    fairingColor: 0xf8fafc,
    fairingTrim: 0x9e1c2c
  })

  return { g, prop, propellers: [], rotor: null, tail: null, secondaryRotor: null, spinners: [] }
}

// ============================================================================
// H1 — MANDALAY ELECTRIC eVTOL (Futuristic Pearl & Carbon Pod + 4 Cyan Duct Fans)
// ============================================================================
export function createElectricEvtol (parent = null) {
  const g = grp(parent)
  const pearl = material(0xf4f6f9, { roughness: 0.18, metalness: 0.22 })
  const carbon = material(0x161c24, { roughness: 0.35, metalness: 0.45 })
  const cyanLed = material(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 1.4, roughness: 0.15 })
  const canopyGlass = material(0x0b1522, { roughness: 0.06, metalness: 0.9 })

  // Sculpted teardrop pod cabin
  ell(g, pearl, [0, 1.98, 0.2], [1.45, 0.98, 3.85])
  ell(g, carbon, [0, 1.18, 0.1], [1.38, 0.56, 3.65])
  ell(g, canopyGlass, [0, 2.02, -1.15], [1.36, 0.88, 2.55])
  // Rear dorsal tail fin arch
  buildVerticalFin(g, pearl, {
    baseZ: 2.2,
    baseY: 2.1,
    rootChord: 1.8,
    tipChord: 0.4,
    height: 1.15,
    sweep: 1.2,
    thickness: 0.14
  })

  // Cyan bumper strip
  addMesh(g, new THREE.TorusGeometry(1.36, 0.045, 10, 28, Math.PI), cyanLed, [0, 1.32, -2.15], [Math.PI / 2, 0, Math.PI], [1.0, 1.15, 1.0])

  // Four sculpted outriggers + ducted shrouds + glowing cyan diffuser rings + 4-blade rotors
  const arms = [
    [-3.75, 2.45, -2.25, 'fan_L_F'],
    [3.75, 2.45, -2.25, 'fan_R_F'],
    [-3.75, 1.75, 2.45, 'fan_L_B'],
    [3.75, 1.75, 2.45, 'fan_R_B']
  ]
  for (const [fx, fy, fz, fanName] of arms) {
    const s = Math.sign(fx)
    rod(g, pearl, [s * 1.15, 2.05, fz * 0.42], [fx * 0.65, fy, fz], 0.18)
    rod(g, carbon, [s * 1.15, 1.96, fz * 0.42], [fx * 0.65, fy - 0.06, fz], 0.14)

    // Shroud ring + glowing cyan inner & outer LED trim
    addMesh(g, new THREE.TorusGeometry(1.75, 0.16, 14, 36), carbon, [fx, fy, fz], [Math.PI / 2, 0, 0])
    addMesh(g, new THREE.TorusGeometry(1.90, 0.045, 10, 36), cyanLed, [fx, fy + 0.03, fz], [Math.PI / 2, 0, 0])
    addMesh(g, new THREE.TorusGeometry(1.59, 0.04, 10, 36), cyanLed, [fx, fy + 0.04, fz], [Math.PI / 2, 0, 0])

    const fan = grp(g, [fx, fy, fz], fanName)
    cyl(fan, pearl, [0, 0, 0], 0.24, 0.24, 0.22)
    for (let b = 0; b < 4; b++) {
      const arm = grp(fan)
      arm.rotation.y = (b * Math.PI) / 2
      box(arm, carbon, [0.82, 0, 0], [1.45, 0.035, 0.22], [0.18, 0, 0])
    }
  }

  buildLandingSkids(g, { halfW: 1.25, minZ: -2.5, maxZ: 2.2, topY: 1.0, color: 0x161c24, glowNose: true })

  return { g, prop: null, propellers: [], rotor: null, tail: null, secondaryRotor: null, spinners: [] }
}

// ============================================================================
// H2 / H3 — EUROCOPTER EC135/H145 RESCUE & POLICE HELICOPTERS (Fenestron Tail)
// ============================================================================
function createEC135Helicopter (parent = null, variant = 'rescue') {
  const g = grp(parent)
  const isPolice = variant === 'police'
  const mainBodyMat = material(isPolice ? 0x0f2554 : 0xdc2626, { roughness: 0.22, metalness: 0.28 })
  const upperCabinMat = material(isPolice ? 0xf8fafc : 0xfafafa, { roughness: 0.22, metalness: 0.15 })
  const darkTrim = material(0x161e29, { roughness: 0.35, metalness: 0.45 })
  const glass = material(0x0d1824, { roughness: 0.07, metalness: 0.88 })

  // Main EC135 fuselage loft
  buildLoftedFuselage(g, isPolice ? mainBodyMat : upperCabinMat, [
    [-4.35, 1.38, 0.06, 0.06, 0.06],
    [-3.95, 1.44, 0.65, 0.56, 0.46],
    [-3.10, 1.68, 1.05, 0.92, 0.72, 0.15],
    [-1.70, 1.98, 1.22, 1.24, 0.86, 0.25],
    [0.80, 2.02, 1.18, 1.26, 0.84, 0.25],
    [2.35, 2.15, 0.76, 0.92, 0.56],
    [3.80, 2.25, 0.34, 0.36, 0.34],
    [6.45, 2.30, 0.24, 0.28, 0.26]
  ])

  // Belly / Cowling & Color Blocking
  ell(g, mainBodyMat, [0, 1.28, 0.0], [1.14, 0.46, 3.6])
  if (!isPolice) {
    // Rescue helicopter: red upper cowling dome & red tail boom
    ell(g, mainBodyMat, [0, 2.95, 0.55], [0.82, 0.52, 2.1])
    cyl(g, mainBodyMat, [0, 2.26, 4.95], 0.30, 0.46, 3.2, [Math.PI / 2, 0, 0], 18)
  } else {
    // Police: white upper band + dark navy dorsal cowling & nose gimbal
    ell(g, upperCabinMat, [0, 2.55, 0.15], [0.95, 0.48, 2.15])
    ell(g, darkTrim, [0, 3.05, 0.65], [0.68, 0.42, 1.75])
    // Nose-mounted FLIR camera/searchlight turret
    cyl(g, darkTrim, [0, 1.02, -3.55], 0.10, 0.10, 0.35)
    ell(g, darkTrim, [0, 0.82, -3.58], [0.24, 0.22, 0.24])
    ell(g, material(0x93c5fd, { emissive: 0x38bdf8, emissiveIntensity: 0.7 }), [0, 0.80, -3.80], [0.10, 0.10, 0.05])
  }

  // Twin rear turbine exhaust nozzles
  for (const s of [-1, 1]) {
    cyl(g, darkTrim, [s * 0.38, 2.98, 2.25], 0.17, 0.22, 0.65, [Math.PI / 2, 0, 0], 14)
    // Expansive wrap-around cockpit & cabin side windows
    box(g, glass, [s * 0.56, 2.12, -2.55], [0.92, 0.78, 0.08], [-0.46, s * -0.45, 0])
    box(g, glass, [s * 1.15, 2.02, -1.35], [0.08, 0.82, 1.38], [0, s * -0.14, 0])
    box(g, glass, [s * 1.18, 2.04, 0.05], [0.08, 0.74, 1.02])
  }

  // Side livery decals (Red Cross or Police Battenberg checkerboard)
  for (const s of [-1, 1]) {
    if (!isPolice) {
      addCanvasDecal(g, (ctx, w, h) => {
        ctx.fillStyle = '#dc2626'
        ctx.fillRect(w * 0.34, h * 0.12, w * 0.32, h * 0.76)
        ctx.fillRect(w * 0.12, h * 0.34, w * 0.76, h * 0.32)
      }, 0.82, 0.82, [s * 1.19, 1.72, 1.18], [0, s * Math.PI / 2, 0], 128, 128)
      addCanvasDecal(g, (ctx, w, h) => {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(w * 0.36, h * 0.14, w * 0.28, h * 0.72)
        ctx.fillRect(w * 0.14, h * 0.36, w * 0.72, h * 0.28)
      }, 0.68, 0.68, [s * 0.14, 3.25, 6.85], [0, s * Math.PI / 2, 0], 128, 128)
    } else {
      addCanvasDecal(g, (ctx, w, h) => {
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 10; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#1d4ed8'
            ctx.fillRect(c * (w / 10), r * (h * 0.45), w / 10, h * 0.45)
          }
        }
        ctx.fillStyle = '#f8fafc'
        ctx.font = 'bold 28px Arial'
        ctx.fillText('POLICE', w * 0.52, h * 0.92)
      }, 2.4, 0.56, [s * 1.16, 1.46, 0.55], [0, s * Math.PI / 2, 0], 320, 96)
    }
  }

  // Police flashing red/blue LED roof lightbar
  if (isPolice) {
    box(g, darkTrim, [0, 3.25, -0.85], [1.05, 0.12, 0.28])
    const redMat = new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff1111, emissiveIntensity: 1.6 })
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 1.6 })
    box(g, redMat, [-0.28, 3.26, -0.85], [0.40, 0.14, 0.30], [0, 0, 0], 'police_strobe_red')
    box(g, blueMat, [0.28, 3.26, -0.85], [0.40, 0.14, 0.30], [0, 0, 0], 'police_strobe_blue')
  }

  // Swept horizontal tail stabilizer with endplates + Shrouded Fenestron Tail Fan
  box(g, mainBodyMat, [0, 2.28, 4.9], [2.45, 0.12, 0.65])
  for (const s of [-1, 1]) {
    box(g, mainBodyMat, [s * 1.22, 2.34, 4.95], [0.10, 0.66, 0.62], [-0.15, 0, 0])
  }
  const shroudMat = mainBodyMat
  const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.14, 12, 28), shroudMat)
  shroud.rotation.y = Math.PI / 2
  shroud.position.set(0, 2.36, 6.62)
  g.add(shroud)
  buildVerticalFin(g, shroudMat, {
    baseZ: 6.1,
    baseY: 2.35,
    rootChord: 1.3,
    tipChord: 0.72,
    height: 1.65,
    sweep: 0.85,
    thickness: 0.18
  })
  buildExposedTailRotor(g, [0, 2.36, 6.62], 6, 0.56, 0)

  buildHeliMainRotor(g, [0, 3.68, -0.15], 4, 5.7, 0x202730, isPolice ? 0x60a5fa : 0xfacc15)
  buildLandingSkids(g, { halfW: 1.25, minZ: -2.4, maxZ: 2.2, topY: 1.05, color: isPolice ? 0x0f2554 : 0x1e252e })

  return {
    g,
    prop: null,
    propellers: [],
    rotor: g.getObjectByName('rotor_main'),
    tail: g.getObjectByName('rotor_tail'),
    secondaryRotor: null,
    spinners: []
  }
}

// ============================================================================
// H4 — ROYAL UTILITY TRANSPORT HELICOPTER (Olive-Drab Black Hawk + Wheels)
// ============================================================================
export function createBlackHawkHelicopter (parent = null) {
  const g = grp(parent)
  const olive = material(0x4c563a, { roughness: 0.72, metalness: 0.14 })
  const oliveDark = material(0x373f2a, { roughness: 0.75, metalness: 0.18 })
  const cockpitGlass = material(0x132018, { roughness: 0.14, metalness: 0.75 })
  const interiorMat = material(0x232722, { roughness: 0.85 })

  // Main Black Hawk hull
  buildLoftedFuselage(g, olive, [
    [-7.2, 1.32, 0.12, 0.12, 0.12],
    [-6.3, 1.44, 0.82, 0.65, 0.52],
    [-4.8, 1.72, 1.32, 1.05, 0.78, 0.25],
    [-2.8, 1.92, 1.48, 1.28, 0.88, 0.35],
    [1.6, 1.92, 1.48, 1.28, 0.88, 0.35],
    [3.5, 2.02, 1.05, 0.98, 0.65, 0.20],
    [5.2, 2.06, 0.44, 0.42, 0.36],
    [9.2, 2.15, 0.28, 0.28, 0.26]
  ])

  // Open side sliding troop cabin bay + interior benches
  box(g, interiorMat, [0, 1.85, -0.3], [2.98, 1.28, 2.55])
  for (const s of [-1, 1]) {
    box(g, oliveDark, [s * 1.46, 1.88, 1.1], [0.10, 1.22, 0.42])
    box(g, oliveDark, [s * 0.55, 1.42, -0.3], [0.42, 0.12, 1.9])
    // Multi-pane armored cockpit glass
    box(g, cockpitGlass, [s * 0.66, 2.18, -4.45], [1.02, 0.74, 0.09], [-0.52, s * -0.45, 0])
    box(g, cockpitGlass, [s * 1.38, 2.05, -2.85], [0.09, 0.78, 1.45])
    // Twin T700 turbine engine nacelles atop cabin
    cyl(g, oliveDark, [s * 0.85, 3.05, 0.35], 0.42, 0.46, 2.95, [Math.PI / 2, 0, 0], 14)
    cyl(g, material(0x1f2428, { metalness: 0.5 }), [s * 0.96, 3.05, 1.95], 0.28, 0.34, 0.52, [Math.PI / 2, 0.22 * s, 0], 12)
  }

  // Long tail boom, low horizontal stabilator, tall canted vertical fin & high tail rotor
  buildVerticalFin(g, olive, {
    baseZ: 7.4,
    baseY: 2.05,
    rootChord: 2.2,
    tipChord: 1.05,
    height: 2.65,
    sweep: 1.6,
    thickness: 0.24
  })
  box(g, olive, [0, 1.95, 8.95], [4.1, 0.14, 0.88])
  buildExposedTailRotor(g, [-0.36, 4.45, 9.75], 4, 1.38, -1)

  // Military wheeled taildragger landing gear resting at y = 0
  const strutMat = material(0x3a4035, { roughness: 0.5, metalness: 0.45 })
  const tireMat = material(0x171a1f, { roughness: 0.88 })
  const rimMat = material(0x4c563a, { roughness: 0.6 })
  const gearMainL = grp(g, [0, 0, 0], 'landing_gear_left')
  const gearMainR = grp(g, [0, 0, 0], 'landing_gear_right')
  for (const [s, gr] of [[-1, gearMainL], [1, gearMainR]]) {
    rod(gr, strutMat, [s * 1.15, 1.38, -1.95], [s * 1.65, 0.42, -2.05], 0.09)
    rod(gr, strutMat, [s * 1.25, 1.85, -1.55], [s * 1.65, 0.42, -2.05], 0.065)
    makeTireWheel(gr, [s * 1.72, 0.42, -2.05], 0.42, 0.30, tireMat, rimMat)
  }
  const tailGear = grp(g, [0, 0, 0], 'landing_gear_nose')
  rod(tailGear, strutMat, [0, 1.85, 7.75], [0, 0.22, 8.25], 0.06)
  makeTireWheel(tailGear, [0, 0.22, 8.25], 0.22, 0.16, tireMat, rimMat)

  buildHeliMainRotor(g, [0, 3.85, -0.55], 4, 7.2, 0x262a24, 0x9ca38c)

  return {
    g,
    prop: null,
    propellers: [],
    rotor: g.getObjectByName('rotor_main'),
    tail: g.getObjectByName('rotor_tail'),
    secondaryRotor: null,
    spinners: []
  }
}

// ============================================================================
// H5 — MANDALAY EXECUTIVE VIP HELICOPTER (Pearl Ivory + Gold Stripe + Glass Pod)
// ============================================================================
export function createVipHeli (parent = null) {
  const g = grp(parent)
  const ivory = material(0xf7f5ef, { roughness: 0.18, metalness: 0.16 })
  const champGold = material(0xcba354, { roughness: 0.24, metalness: 0.55 })
  const charcoal = material(0x28303b, { roughness: 0.35 })
  const canopy = material(0x101c28, { roughness: 0.06, metalness: 0.88 })

  buildLoftedFuselage(g, ivory, [
    [-3.95, 1.34, 0.06, 0.06, 0.06],
    [-3.40, 1.48, 0.72, 0.62, 0.44],
    [-2.40, 1.82, 1.15, 1.06, 0.68, 0.2],
    [-0.20, 2.02, 1.24, 1.18, 0.74, 0.25],
    [1.75, 2.08, 0.88, 0.92, 0.56],
    [3.20, 2.15, 0.36, 0.38, 0.32],
    [6.60, 2.22, 0.22, 0.24, 0.22]
  ])

  // Expansive panoramic tinted glass bubble nose & side windows
  ell(g, canopy, [0, 1.98, -1.55], [1.14, 0.96, 2.05])
  for (const s of [-1, 1]) {
    box(g, canopy, [s * 1.19, 1.98, 0.05], [0.06, 0.76, 1.25])
    // Sleek champagne-gold & charcoal sweeping belt stripe
    box(g, champGold, [s * 1.23, 1.46, 0.35], [0.04, 0.10, 4.1], [0, s * -0.05, 0])
    box(g, charcoal, [s * 1.23, 1.36, 0.35], [0.04, 0.06, 4.1], [0, s * -0.05, 0])
  }

  // Smooth upper engine housing + exhaust pipe
  ell(g, ivory, [0, 2.98, 0.55], [0.74, 0.48, 1.95])
  cyl(g, charcoal, [0, 3.02, 2.35], 0.18, 0.22, 0.62, [Math.PI / 2, 0, 0])

  // Sleek tailplane with endplate fins + swept vertical fin + exposed tail rotor
  box(g, ivory, [0, 2.20, 4.75], [2.2, 0.10, 0.55])
  for (const s of [-1, 1]) {
    box(g, ivory, [s * 1.10, 2.25, 4.8], [0.08, 0.55, 0.52])
  }
  buildVerticalFin(g, ivory, {
    baseZ: 5.8,
    baseY: 2.2,
    rootChord: 1.15,
    tipChord: 0.58,
    height: 1.55,
    sweep: 0.85,
    thickness: 0.16
  })
  buildExposedTailRotor(g, [-0.24, 2.30, 6.65], 2, 0.88, -1)

  buildHeliMainRotor(g, [0, 3.68, -0.15], 4, 5.5, 0x27303a, 0xd4ad56)
  buildLandingSkids(g, { halfW: 1.22, minZ: -2.4, maxZ: 2.1, topY: 1.0, color: 0xf4f2ec })

  return {
    g,
    prop: null,
    propellers: [],
    rotor: g.getObjectByName('rotor_main'),
    tail: g.getObjectByName('rotor_tail'),
    secondaryRotor: null,
    spinners: []
  }
}

/**
 * Dispatcher building all 10 high-detail V10/V11.6 aircraft designs by ID or alias.
 */
export function buildV10AircraftModel (idOrVariant, parent = null) {
  const key = String(idOrVariant || '').toUpperCase()
  let res
  if (key === 'A1' || key === 'JET_AIRLINER') res = createSkylineAirliner(parent)
  else if (key === 'A2' || key === 'JET') res = createExecutiveJet(parent)
  else if (key === 'A3' || key === 'TWIN') res = createRegionalTurboprop(parent)
  else if (key === 'A4' || key === 'CARGO') res = createHeavyCargoJet(parent)
  else if (key === 'A5' || key === 'TRAINER') res = createCessnaTrainer(parent)
  else if (key === 'H1' || key === 'EVTOL') res = createElectricEvtol(parent)
  else if (key === 'H2' || key === 'RESCUE') res = createEC135Helicopter(parent, 'rescue')
  else if (key === 'H3' || key === 'POLICE') res = createEC135Helicopter(parent, 'police')
  else if (key === 'H4' || key === 'CHINOOK' || key === 'BLACKHAWK') res = createBlackHawkHelicopter(parent)
  else res = createVipHeli(parent)
  return res
}

// Preserved exported adapters used by vehicles.js / legacy entry points
export function createTrainerAircraft (parent) {
  return createCessnaTrainer(parent)
}

export function createChinookAircraft (parent) {
  return createBlackHawkHelicopter(parent)
}

export function createMAIAirbus (parent) {
  return createSkylineAirliner(parent)
}
