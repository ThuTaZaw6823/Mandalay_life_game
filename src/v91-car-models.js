import * as THREE from 'three'

const MAT_CACHE = new Map()
const TEX_CACHE = new Map()

function mat (color, roughness = 0.42, metalness = 0.16, extra = {}) {
  const key = `${color}|${roughness}|${metalness}|${JSON.stringify(extra)}`
  if (!MAT_CACHE.has(key)) {
    MAT_CACHE.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }))
  }
  return MAT_CACHE.get(key)
}

function texMat (key, drawer, roughness = 0.36, metalness = 0.08, extra = {}) {
  if (typeof document === 'undefined') {
    return mat(extra.fallbackColor ?? 0xf1f5f9, roughness, metalness)
  }
  if (!TEX_CACHE.has(key)) {
    const canvas = document.createElement('canvas')
    canvas.width = extra.cw || 512
    canvas.height = extra.ch || 256
    const ctx = canvas.getContext('2d')
    drawer(ctx, canvas.width, canvas.height)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    TEX_CACHE.set(key, new THREE.MeshStandardMaterial({
      map,
      roughness,
      metalness,
      transparent: Boolean(extra.transparent)
    }))
  }
  return TEX_CACHE.get(key)
}

function addMesh (parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], cast = true) {
  const m = new THREE.Mesh(geo, material)
  m.position.set(pos[0], pos[1], pos[2])
  m.rotation.set(rot[0], rot[1], rot[2])
  m.castShadow = cast
  m.receiveShadow = true
  parent.add(m)
  return m
}

function box (parent, w, h, d, material, pos = [0, 0, 0], rot = [0, 0, 0], cast = true) {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), material, pos, rot, cast)
}

function cyl (parent, rt, rb, h, seg, material, pos = [0, 0, 0], rot = [0, 0, 0], cast = true) {
  return addMesh(parent, new THREE.CylinderGeometry(rt, rb, h, seg), material, pos, rot, cast)
}

function mirrorPair (parent, fn) {
  fn(1)
  fn(-1)
}

/**
 * Extrudes a 2D side-profile Shape (s along -Z..+Z, y upward from 0),
 * rotates so local -Z is forward nose and +Z is rear tail, and optionally
 * narrows upper greenhouse (tumblehome) and extreme nose/tail corners.
 */
function buildProfileGeometry (points, width, opts = {}) {
  const shape = new THREE.Shape()
  shape.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1])
  shape.closePath()

  const bevelSize = opts.bevelSize ?? 0.035
  const bevelThick = opts.bevelThickness ?? 0.055
  const coreDepth = Math.max(0.08, width - bevelThick * 2)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: opts.bevel !== false,
    bevelSize,
    bevelThickness: bevelThick,
    bevelSegments: opts.bevelSegments ?? 2,
    curveSegments: 6
  })
  geo.translate(0, 0, -coreDepth / 2)
  // Shape +X -> car nose (-Z); Shape +Z -> car right (+X)
  geo.rotateY(Math.PI / 2)

  const pos = geo.attributes.position
  const yBelt = opts.tumbleStartY ?? 999
  const yRoof = opts.tumbleEndY ?? 999
  const topFactor = opts.topFactor ?? 0.82
  const halfL = opts.halfLen ?? 2.2
  const noseRound = opts.noseRound ?? 0.14
  const tailRound = opts.tailRound ?? 0.10

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (y > yBelt && yRoof > yBelt) {
      const t = Math.min(1, Math.max(0, (y - yBelt) / (yRoof - yBelt)))
      x *= 1 - t * (1 - topFactor)
    }
    if (noseRound > 0 && z < -halfL * 0.52) {
      const nt = Math.min(1, (-z - halfL * 0.52) / (halfL * 0.48))
      x *= 1 - nt * nt * noseRound
    }
    if (tailRound > 0 && z > halfL * 0.58) {
      const tt = Math.min(1, (z - halfL * 0.58) / (halfL * 0.42))
      x *= 1 - tt * tt * tailRound
    }
    pos.setX(i, x)
  }
  geo.computeVertexNormals()
  return geo
}

function drawPagoda (ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  const tiers = [
    [0.08, 0.24, 1.0],
    [0.24, 0.40, 0.78],
    [0.40, 0.56, 0.58],
    [0.56, 0.72, 0.38],
    [0.72, 0.86, 0.22],
    [0.86, 1.0, 0.08]
  ]
  for (const [b, t, frac] of tiers) {
    const bw = w * frac
    const tw = bw * 0.68
    const yb = y - b * h
    const yt = y - t * h
    ctx.beginPath()
    ctx.moveTo(x - bw / 2, yb)
    ctx.lineTo(x + bw / 2, yb)
    ctx.lineTo(x + tw / 2, yt)
    ctx.lineTo(x - tw / 2, yt)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillRect(x - w * 0.025, y - h, w * 0.05, h * 0.2)
}

function plateMaterial (bg = '#11161f', fg = '#f8fafc', border = '#64748b') {
  const key = `plate|${bg}|${fg}|${border}`
  return texMat(key, (ctx, w, h) => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = border
    ctx.lineWidth = 10
    ctx.strokeRect(8, 8, w - 16, h - 16)
    ctx.fillStyle = fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 54px sans-serif'
    ctx.fillText('MANDALAY', w / 2, h * 0.36)
    ctx.font = 'bold 46px sans-serif'
    ctx.fillText('LIFE GAME', w / 2, h * 0.70)
  }, 0.35, 0.12, { cw: 384, ch: 192, fallbackColor: bg === '#facc15' ? 0xfacc15 : 0x181e29 })
}

function sideGraphicMaterial (kind) {
  if (kind === 'taxi') {
    return texMat('taxiSide', (ctx, w, h) => {
      ctx.fillStyle = '#f5b816'
      ctx.fillRect(0, 0, w, h)
      const sq = 22
      for (let i = 0; i * sq < w; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#11151d' : '#f5b816'
        ctx.fillRect(i * sq, 0, sq, 20)
        ctx.fillStyle = i % 2 === 1 ? '#11151d' : '#f5b816'
        ctx.fillRect(i * sq, h - 20, sq, 20)
      }
      ctx.fillStyle = '#11151d'
      ctx.font = '900 72px sans-serif'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText('TAXI', 28, h * 0.42)
      ctx.font = 'bold 34px sans-serif'
      ctx.fillText('MANDALAY', 28, h * 0.70)
      drawPagoda(ctx, w * 0.78, h * 0.80, 120, 125, '#14171d')
      ctx.fillRect(w * 0.56, h * 0.74, w * 0.40, 12)
    }, 0.30, 0.14, { cw: 512, ch: 220, fallbackColor: 0xf5b816 })
  }
  if (kind === 'taxiSign') {
    return texMat('taxiRoof', (ctx, w, h) => {
      ctx.fillStyle = '#fbbf24'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#11151d'
      ctx.lineWidth = 8
      ctx.strokeRect(8, 8, w - 16, h - 16)
      ctx.fillStyle = '#11151d'
      ctx.font = '900 84px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('TAXI', w / 2, h / 2 + 4)
    }, 0.25, 0.05, { cw: 256, ch: 128, fallbackColor: 0xfbbf24 })
  }
  if (kind === 'tuktuk') {
    return texMat('tuktukSide', (ctx, w, h) => {
      ctx.fillStyle = '#ead8b1'
      ctx.fillRect(0, 0, w, h * 0.58)
      ctx.fillStyle = '#1e5b33'
      ctx.fillRect(0, h * 0.58, w, h * 0.42)
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(0, h * 0.56, w, 6)
      drawPagoda(ctx, w * 0.48, h * 0.58, 125, 118, '#1e5b33')
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = '#1e5b33'
        ctx.fillRect(14 + i * 40, h * 0.48, 20, h * 0.12)
      }
    }, 0.38, 0.08, { cw: 512, ch: 220, fallbackColor: 0xead8b1 })
  }
  if (kind === 'delivery') {
    return texMat('deliveryBox', (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(0, 0, w, h)
      // Orange isometric box icon
      ctx.fillStyle = '#f97316'
      ctx.beginPath()
      ctx.moveTo(86, 46); ctx.lineTo(132, 70); ctx.lineTo(86, 94); ctx.lineTo(40, 70); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#ea580c'
      ctx.beginPath()
      ctx.moveTo(40, 72); ctx.lineTo(84, 96); ctx.lineTo(84, 150); ctx.lineTo(40, 126); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#fb923c'
      ctx.beginPath()
      ctx.moveTo(132, 72); ctx.lineTo(88, 96); ctx.lineTo(88, 150); ctx.lineTo(132, 126); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#0f172a'
      ctx.font = '900 44px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('MANDALAY', 152, 92)
      ctx.font = '900 38px sans-serif'
      ctx.fillText('LIFE GAME', 152, 136)
      ctx.fillStyle = '#f97316'
      ctx.font = '900 40px sans-serif'
      ctx.fillText('DELIVERY', 152, 182)
      // Swooping orange wave + pagoda silhouette
      ctx.beginPath()
      ctx.moveTo(0, h)
      ctx.quadraticCurveTo(w * 0.42, h * 0.72, w, h * 0.62)
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fill()
      drawPagoda(ctx, w * 0.84, h * 0.84, 110, 115, '#ea580c')
    }, 0.28, 0.10, { cw: 512, ch: 256, fallbackColor: 0xf8fafc })
  }
  return mat(0xf8fafc)
}

function addPlate (parent, pos, rotY, bg = '#11161f', fg = '#f8fafc', border = '#64748b', scale = 1) {
  box(parent, 0.42 * scale, 0.16 * scale, 0.025, plateMaterial(bg, fg, border), pos, [0, rotY, 0], false)
}

function addPagodaBadge (parent, pos, rotY, scale = 1, material = mat(0xe2e8f0, 0.20, 0.85)) {
  const g = new THREE.Group()
  g.position.set(pos[0], pos[1], pos[2])
  g.rotation.y = rotY
  const tiers = [
    [0.012, 0.15, 0.03],
    [0.042, 0.11, 0.025],
    [0.068, 0.075, 0.022],
    [0.095, 0.045, 0.025],
    [0.125, 0.014, 0.04]
  ]
  for (const [y, w, h] of tiers) {
    box(g, w * scale, h * scale, 0.024 * scale, material, [0, y * scale, 0], [0, 0, 0], false)
  }
  parent.add(g)
  return g
}

function addMBadge (parent, pos, rotY, scale = 1, material = mat(0xe2e8f0, 0.18, 0.85)) {
  const g = new THREE.Group()
  g.position.set(pos[0], pos[1], pos[2])
  g.rotation.y = rotY
  const bar = (x, y, w, h, rz = 0) => box(g, w * scale, h * scale, 0.024 * scale, material, [x * scale, y * scale, 0], [0, 0, rz], false)
  bar(-0.055, 0, 0.022, 0.11, 0.14)
  bar(0.055, 0, 0.022, 0.11, -0.14)
  bar(-0.022, 0.008, 0.02, 0.085, -0.45)
  bar(0.022, 0.008, 0.02, 0.085, 0.45)
  parent.add(g)
  return g
}

function addWheelWell (parent, x, y, z, r, w) {
  const sign = x === 0 ? 0 : Math.sign(x)
  const wellMat = mat(0x0f1217, 0.92, 0.02, { side: THREE.DoubleSide })
  const geo = new THREE.CylinderGeometry(r * 1.12, r * 1.12, w * 1.12, 12, 1, true, 0.12, Math.PI - 0.24)
  addMesh(parent, geo, wellMat, [x - sign * 0.06, y + 0.04, z], [0, 0, Math.PI / 2], false)
}

function addWheel (parent, spinners, steerPivots, opts, lowDetail = false) {
  const {
    x,
    r,
    z,
    w = 0.25,
    front = false,
    centerFenderColor = null,
    style = 'twin5',
    rimColor = 0xdbe2ea,
    caliperColor = null
  } = opts

  const seg = lowDetail ? 14 : 22
  const pivot = new THREE.Group()
  pivot.position.set(x, r, z)
  parent.add(pivot)
  if (front) steerPivots.push(pivot)

  // Non-spinning brake caliper & front fork for centered 3-wheeler
  if (!lowDetail && caliperColor != null && x !== 0) {
    const side = Math.sign(x)
    const calMat = mat(caliperColor, 0.35, 0.35)
    box(pivot, 0.06, r * 0.32, r * 0.24, calMat, [-side * (w * 0.14), r * 0.22, r * 0.24], [0.35, 0, 0], false)
  }
  if (x === 0 && centerFenderColor != null) {
    const forkMat = mat(0x1b2028, 0.5, 0.6)
    const fendMat = mat(centerFenderColor, 0.28, 0.20, { side: THREE.DoubleSide })
    mirrorPair(pivot, (s) => {
      box(pivot, 0.045, r * 1.15, 0.055, forkMat, [s * (w * 0.68), r * 0.35, -0.02], [0.16, 0, 0], true)
    })
    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.18, r * 1.18, w * 1.24, 14, 1, true, Math.PI * 0.18, Math.PI * 0.78),
      fendMat
    )
    arch.rotation.set(0, 0, Math.PI / 2)
    arch.castShadow = true
    pivot.add(arch)
    // Cream center pinstripe on tuk-tuk front fender
    box(pivot, 0.035, 0.015, r * 1.32, mat(0xead8b1, 0.4, 0.1), [0, r * 1.19, -0.02], [0.15, 0, 0], false)
  }

  const spin = new THREE.Group()
  pivot.add(spin)
  spinners.push(spin)

  const tireMat = mat(0x16181d, 0.86, 0.05)
  const sideMat = mat(0x22262e, 0.78, 0.08)
  const rimMat = mat(rimColor, 0.22, 0.82)
  const darkRim = mat(0x20252e, 0.35, 0.72)

  cyl(spin, r, r, w, seg, tireMat, [0, 0, 0], [0, 0, Math.PI / 2], true)
  cyl(spin, r * 0.96, r * 0.96, w * 1.04, seg, sideMat, [0, 0, 0], [0, 0, Math.PI / 2], false)
  cyl(spin, r * 0.66, r * 0.66, w * 1.05, seg, darkRim, [0, 0, 0], [0, 0, Math.PI / 2], false)
  cyl(spin, r * 0.64, r * 0.64, w * 1.07, Math.max(12, seg - 4), rimMat, [0, 0, 0], [0, 0, Math.PI / 2], false)
  cyl(spin, r * 0.56, r * 0.56, w * 1.08, Math.max(12, seg - 4), darkRim, [0, 0, 0], [0, 0, Math.PI / 2], false)

  const spokeCount = style === 'multi' ? 10 : style === 'offroad' ? 6 : 5
  const spokeRot = style === 'blade5' ? 0.28 : 0
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2
    if (style === 'twin5') {
      for (const d of [-0.14, 0.14]) {
        const y = Math.cos(a + d) * r * 0.30
        const z = Math.sin(a + d) * r * 0.30
        box(spin, w * 1.10, r * 0.54, 0.028, rimMat, [0, y, z], [a + d, 0, 0], false)
      }
    } else if (style === 'blade5') {
      const y = Math.cos(a) * r * 0.29
      const z = Math.sin(a) * r * 0.29
      box(spin, w * 1.10, r * 0.54, 0.085, rimMat, [0, y, z], [a + spokeRot, 0, 0], false)
      box(spin, w * 1.11, r * 0.42, 0.025, darkRim, [0, y, z], [a + spokeRot, 0, 0], false)
    } else if (style === 'steel') {
      const y = Math.cos(a) * r * 0.32
      const z = Math.sin(a) * r * 0.32
      box(spin, w * 1.09, r * 0.14, 0.045, darkRim, [0, y, z], [a, 0, 0], false)
    } else {
      const thick = style === 'multi' ? 0.024 : 0.044
      const y = Math.cos(a) * r * 0.29
      const z = Math.sin(a) * r * 0.29
      box(spin, w * 1.10, r * 0.54, thick, rimMat, [0, y, z], [a, 0, 0], false)
    }
  }
  cyl(spin, r * 0.17, r * 0.17, w * 1.12, 10, rimMat, [0, 0, 0], [0, 0, Math.PI / 2], false)
  cyl(spin, r * 0.09, r * 0.09, w * 1.13, 8, mat(0x161920, 0.3, 0.7), [0, 0, 0], [0, 0, Math.PI / 2], false)
}

function addSideMirrors (parent, halfW, y, z, color, stripeColor = null, stemArm = false) {
  const capMat = mat(color, 0.26, 0.35)
  const armMat = mat(0x15181e, 0.5, 0.2)
  mirrorPair(parent, (s) => {
    const mx = halfW + (stemArm ? 0.14 : 0.07)
    if (stemArm) {
      box(parent, 0.18, 0.026, 0.032, armMat, [halfW + 0.06, y + 0.03, z], [0, 0, s * 0.15], false)
      box(parent, 0.17, 0.024, 0.03, armMat, [halfW + 0.06, y - 0.06, z], [0, 0, -s * 0.12], false)
      box(parent, 0.06, 0.22, 0.11, capMat, [mx, y, z], [0, 0, 0], true)
    } else {
      box(parent, 0.10, 0.036, 0.05, armMat, [halfW + 0.02, y - 0.02, z], [0, 0, 0], false)
      box(parent, 0.15, 0.075, 0.11, capMat, [mx, y, z], [0, s * 0.18, 0], true)
      if (stripeColor != null) {
        box(parent, 0.16, 0.022, 0.08, mat(stripeColor, 0.25, 0.3, { emissive: stripeColor, emissiveIntensity: 0.15 }), [mx, y, z - 0.018], [0, s * 0.18, 0], false)
      }
    }
  })
}

function addDoorHandles (parent, halfW, y, frontZ, rearZ, color = 0x1b2028) {
  const m = mat(color, 0.25, 0.7)
  mirrorPair(parent, (s) => {
    box(parent, 0.03, 0.032, 0.15, m, [s * halfW, y, frontZ], [0, 0, 0], false)
    if (rearZ != null) box(parent, 0.03, 0.032, 0.15, m, [s * halfW, y, rearZ], [0, 0, 0], false)
  })
}

function addCLamps (parent, x, y, z, color, w = 0.30, h = 0.13, isRear = false) {
  const lampMat = mat(color, 0.12, 0.1, { emissive: color, emissiveIntensity: 1.5 })
  const housing = mat(0x0f1318, 0.25, 0.5)
  mirrorPair(parent, (s) => {
    const g = new THREE.Group()
    g.position.set(s * x, y, z)
    g.rotation.y = s * (isRear ? -0.10 : 0.12)
    box(g, w, h, 0.055, housing, [0, 0, 0], [0, 0, 0], false)
    box(g, w * 0.88, 0.024, 0.068, lampMat, [0, h * 0.32, 0], [0, 0, 0], false)
    box(g, w * 0.82, 0.024, 0.068, lampMat, [0, -h * 0.32, 0], [0, 0, 0], false)
    box(g, 0.03, h * 0.86, 0.068, lampMat, [s * w * 0.40, 0, 0], [0, 0, 0], false)
    if (!isRear) {
      box(g, w * 0.46, h * 0.36, 0.065, mat(0xe0f2fe, 0.1, 0.2, { emissive: 0xe0f2fe, emissiveIntensity: 1.2 }), [-s * w * 0.12, 0, 0], [0, 0, 0], false)
    }
    parent.add(g)
  })
}

function addFullRearBar (parent, halfW, y, z) {
  const barMat = mat(0xef4444, 0.1, 0.1, { emissive: 0xef4444, emissiveIntensity: 1.55 })
  box(parent, halfW * 1.72, 0.045, 0.055, mat(0x11151d, 0.3, 0.4), [0, y, z], [0, 0, 0], false)
  box(parent, halfW * 1.66, 0.028, 0.065, barMat, [0, y, z + 0.005], [0, 0, 0], false)
  mirrorPair(parent, (s) => {
    box(parent, 0.24, 0.085, 0.065, barMat, [s * halfW * 0.72, y, z + 0.004], [0, 0, 0], false)
  })
}

function addSharkFin (parent, y, z, color) {
  box(parent, 0.036, 0.10, 0.20, mat(color, 0.25, 0.4), [0, y + 0.045, z], [-0.36, 0, 0], false)
}

function addExhaustTips (parent, x, y, z, quad = false) {
  const tipMat = mat(0xe2e8f0, 0.15, 0.92)
  const holeMat = mat(0x0b0d11, 0.9, 0.1)
  mirrorPair(parent, (s) => {
    const offsets = quad ? [0, s * 0.12] : [0]
    for (const dx of offsets) {
      cyl(parent, 0.045, 0.045, 0.10, 10, tipMat, [s * x + dx, y, z], [Math.PI / 2, 0, 0], false)
      cyl(parent, 0.032, 0.032, 0.11, 8, holeMat, [s * x + dx, y, z + 0.004], [Math.PI / 2, 0, 0], false)
    }
  })
}

function buildCompactHatchback (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 2.18
  const L = spec.length ?? 4.22
  const H = spec.height ?? 1.54
  const hw = W / 2
  const hl = L / 2
  const wr = H * 0.24
  const wzF = -L * 0.31
  const wzR = L * 0.30
  const bodyColor = spec.color ?? 0x2f343c
  const accentRed = 0xdc2626

  const paintMat = mat(bodyColor, 0.26, 0.42)
  const darkTrim = mat(0x16191f, 0.58, 0.18)
  const redMat = mat(accentRed, 0.26, 0.25)
  const glassMat = mat(0x1c2836, 0.08, 0.32, { transparent: true, opacity: 0.72 })

  // Lower sporty body shell + hatch silhouette
  const lowerGeo = buildProfileGeometry([
    [hl * 0.96, 0.19], [hl * 0.99, 0.36], [hl * 0.92, 0.66],
    [hl * 0.46, 0.79], [hl * 0.06, 0.92], [-hl * 0.88, 0.95],
    [-hl * 0.98, 0.55], [-hl * 0.95, 0.21], [0, 0.19]
  ], W * 0.96, { tumbleStartY: 0.68, tumbleEndY: 0.96, topFactor: 0.94, halfLen: hl, noseRound: 0.16, tailRound: 0.14 })
  addMesh(root, lowerGeo, paintMat)

  // Hatchback greenhouse roof
  const upperGeo = buildProfileGeometry([
    [hl * 0.46, 0.77], [hl * 0.06, H * 0.97], [-hl * 0.56, H * 0.98],
    [-hl * 0.90, 0.92], [-hl * 0.86, 0.76]
  ], W * 0.88, { bevelSize: 0.03, bevelThickness: 0.05, tumbleStartY: 0.78, tumbleEndY: H, topFactor: 0.78, halfLen: hl, noseRound: 0.10, tailRound: 0.12 })
  addMesh(root, upperGeo, glassMat)

  // Sculpted painted roof cap + A/C pillars
  const roofGeo = buildProfileGeometry([
    [hl * 0.10, H * 0.92], [-hl * 0.58, H * 0.93], [-hl * 0.64, H * 0.98], [hl * 0.04, H * 0.99]
  ], W * 0.72, { bevelSize: 0.02, bevelThickness: 0.03, halfLen: hl })
  addMesh(root, roofGeo, paintMat)

  // Rear hatch roof spoiler with red center brake bar
  box(root, W * 0.66, 0.07, 0.24, darkTrim, [0, H * 0.97, hl * 0.83], [-0.18, 0, 0], true)
  box(root, W * 0.24, 0.022, 0.04, mat(0xef4444, 0.1, 0.1, { emissive: 0xef4444, emissiveIntensity: 1.5 }), [0, H * 0.99, hl * 0.94], [0, 0, 0], false)
  addSharkFin(root, H * 0.98, hl * 0.45, bodyColor)

  // Honey-comb grille & silver M logo + front red splitter lip
  box(root, W * 0.54, 0.28, 0.08, darkTrim, [0, 0.42, -hl * 0.97], [0.08, 0, 0], false)
  addMBadge(root, [0, 0.46, -hl * 1.005], 0, 1.05)
  addCLamps(root, hw * 0.64, 0.59, -hl * 0.94, 0xf8fafc, 0.30, 0.12, false)
  box(root, W * 0.88, 0.045, 0.16, redMat, [0, 0.18, -hl * 0.95], [0, 0, 0], false)
  mirrorPair(root, (s) => {
    box(root, 0.18, 0.20, 0.08, darkTrim, [s * hw * 0.76, 0.34, -hl * 0.95], [0, s * 0.15, 0], false)
    box(root, 0.05, 0.04, L * 0.42, redMat, [s * hw * 0.95, 0.20, 0], [0, 0, 0], false)
    box(root, 0.04, 0.06, L * 0.44, darkTrim, [s * hw * 0.94, 0.18, 0], [0, 0, 0], false)
  })

  // Rear diffuser + red trim + C-taillights + plates
  box(root, W * 0.84, 0.14, 0.08, darkTrim, [0, 0.24, hl * 0.96], [0, 0, 0], false)
  box(root, W * 0.78, 0.028, 0.08, redMat, [0, 0.21, hl * 0.975], [0, 0, 0], false)
  addCLamps(root, hw * 0.68, 0.82, hl * 0.94, 0xef4444, 0.30, 0.13, true)
  addMBadge(root, [0, 0.80, hl * 0.97], Math.PI, 0.85)
  addPlate(root, [0, 0.39, -hl * 0.99], Math.PI)
  addPlate(root, [0, 0.56, hl * 0.97], 0)

  addSideMirrors(root, hw * 0.93, 0.84, -hl * 0.22, bodyColor, accentRed)
  addDoorHandles(root, hw * 0.96, 0.72, -hl * 0.02, hl * 0.32, bodyColor)

  for (const z of [wzF, wzR]) {
    const front = z < 0
    for (const s of [-1, 1]) {
      const wx = s * hw * 0.85
      addWheelWell(root, wx, wr, z, wr, 0.25)
      addWheel(root, spinners, steerPivots, {
        x: wx, r: wr, z, w: 0.24, front, style: 'twin5', rimColor: 0xe2e8f0, caliperColor: accentRed
      }, lowDetail)
    }
  }
}

function buildUrbanSedan (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 2.24
  const L = spec.length ?? 4.68
  const H = spec.height ?? 1.50
  const hw = W / 2
  const hl = L / 2
  const wr = H * 0.24
  const wzF = -L * 0.31
  const wzR = L * 0.30
  const bodyColor = spec.color ?? 0xa8b0ba

  const paintMat = mat(bodyColor, 0.24, 0.52)
  const chromeMat = mat(0xf1f5f9, 0.14, 0.92)
  const darkTrim = mat(0x16191f, 0.55, 0.20)
  const glassMat = mat(0x1d2938, 0.08, 0.35, { transparent: true, opacity: 0.72 })

  // 3-box sedan profile
  const lowerGeo = buildProfileGeometry([
    [hl * 0.96, 0.18], [hl * 0.99, 0.38], [hl * 0.92, 0.67],
    [hl * 0.42, 0.79], [hl * 0.05, 0.86], [-hl * 0.66, 0.90],
    [-hl * 0.96, 0.84], [-hl * 0.98, 0.46], [-hl * 0.94, 0.20], [0, 0.18]
  ], W * 0.96, { tumbleStartY: 0.66, tumbleEndY: 0.92, topFactor: 0.94, halfLen: hl, noseRound: 0.16, tailRound: 0.14 })
  addMesh(root, lowerGeo, paintMat)

  const upperGeo = buildProfileGeometry([
    [hl * 0.42, 0.76], [hl * 0.02, H * 0.97], [-hl * 0.46, H * 0.96],
    [-hl * 0.72, 0.86], [-hl * 0.66, 0.76]
  ], W * 0.86, { bevelSize: 0.03, bevelThickness: 0.05, tumbleStartY: 0.76, tumbleEndY: H, topFactor: 0.78, halfLen: hl, noseRound: 0.10, tailRound: 0.10 })
  addMesh(root, upperGeo, glassMat)

  const roofGeo = buildProfileGeometry([
    [hl * 0.04, H * 0.92], [-hl * 0.46, H * 0.92], [-hl * 0.50, H * 0.98], [0, H * 0.98]
  ], W * 0.70, { bevelSize: 0.02, bevelThickness: 0.03, halfLen: hl })
  addMesh(root, roofGeo, paintMat)
  addSharkFin(root, H * 0.98, hl * 0.36, bodyColor)

  // Hex grille + chrome upper brow + silver M badge
  box(root, W * 0.54, 0.25, 0.08, darkTrim, [0, 0.42, -hl * 0.97], [0.08, 0, 0], false)
  box(root, W * 0.60, 0.032, 0.08, chromeMat, [0, 0.55, -hl * 0.975], [0, 0, 0], false)
  addMBadge(root, [0, 0.45, -hl * 1.01], 0, 1.0)
  addCLamps(root, hw * 0.66, 0.58, -hl * 0.93, 0xf8fafc, 0.32, 0.11, false)
  mirrorPair(root, (s) => {
    box(root, 0.20, 0.09, 0.07, darkTrim, [s * hw * 0.72, 0.30, -hl * 0.96], [0, s * 0.14, 0], false)
    box(root, 0.024, 0.024, L * 0.42, chromeMat, [s * hw * 0.93, 0.22, 0], [0, 0, 0], false)
  })

  // Rear LED taillights + chrome trunk brow + plates
  addCLamps(root, hw * 0.66, 0.76, hl * 0.94, 0xef4444, 0.34, 0.11, true)
  box(root, W * 0.52, 0.024, 0.05, chromeMat, [0, 0.74, hl * 0.96], [0, 0, 0], false)
  box(root, W * 0.80, 0.12, 0.07, darkTrim, [0, 0.24, hl * 0.96], [0, 0, 0], false)
  addMBadge(root, [0, 0.78, hl * 0.97], Math.PI, 0.82)
  addPlate(root, [0, 0.34, -hl * 0.99], Math.PI)
  addPlate(root, [0, 0.58, hl * 0.97], 0)
  addExhaustTips(root, hw * 0.56, 0.22, hl * 0.97, false)

  addSideMirrors(root, hw * 0.93, 0.81, -hl * 0.20, bodyColor)
  addDoorHandles(root, hw * 0.95, 0.70, -hl * 0.04, hl * 0.26, 0xdbe2ea)

  for (const z of [wzF, wzR]) {
    const front = z < 0
    for (const s of [-1, 1]) {
      const wx = s * hw * 0.86
      addWheelWell(root, wx, wr, z, wr, 0.25)
      addWheel(root, spinners, steerPivots, {
        x: wx, r: wr, z, w: 0.24, front, style: 'twin5', rimColor: 0xe2e8f0
      }, lowDetail)
    }
  }
}

function buildSportCoupe (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 2.34
  const L = spec.length ?? 4.78
  const H = spec.height ?? 1.32
  const hw = W / 2
  const hl = L / 2
  const wr = H * 0.27
  const wzF = -L * 0.30
  const wzR = L * 0.29
  const bodyColor = spec.color ?? 0x16399e
  const roofColor = spec.roof ?? 0x11151d

  const paintMat = mat(bodyColor, 0.22, 0.48)
  const blackAero = mat(roofColor, 0.25, 0.35)
  const glassMat = mat(0x16212e, 0.06, 0.38, { transparent: true, opacity: 0.75 })

  // Sleek wide wedge fastback body
  const lowerGeo = buildProfileGeometry([
    [hl * 0.98, 0.16], [hl * 1.00, 0.32], [hl * 0.90, 0.57],
    [hl * 0.40, 0.70], [-hl * 0.84, 0.80], [-hl * 0.96, 0.76],
    [-hl * 0.98, 0.40], [-hl * 0.95, 0.17], [0, 0.16]
  ], W * 0.98, { tumbleStartY: 0.56, tumbleEndY: 0.82, topFactor: 0.92, halfLen: hl, noseRound: 0.20, tailRound: 0.16 })
  addMesh(root, lowerGeo, paintMat)

  const upperGeo = buildProfileGeometry([
    [hl * 0.36, 0.68], [-hl * 0.04, H * 0.98], [-hl * 0.68, 0.88],
    [-hl * 0.80, 0.72], [-hl * 0.62, 0.68]
  ], W * 0.84, { bevelSize: 0.025, bevelThickness: 0.045, tumbleStartY: 0.68, tumbleEndY: H, topFactor: 0.75, halfLen: hl, noseRound: 0.12, tailRound: 0.14 })
  addMesh(root, upperGeo, glassMat)

  // Gloss black painted roof
  const roofGeo = buildProfileGeometry([
    [hl * 0.02, H * 0.93], [-hl * 0.48, H * 0.91], [-hl * 0.54, H * 0.98], [-hl * 0.02, H * 0.99]
  ], W * 0.68, { bevelSize: 0.018, bevelThickness: 0.025, halfLen: hl })
  addMesh(root, roofGeo, blackAero)

  // Hood vents & lower aero splitter + side skirts
  mirrorPair(root, (s) => {
    box(root, 0.24, 0.028, 0.36, blackAero, [s * hw * 0.34, 0.64, -hl * 0.60], [0.16, 0, 0], false)
    box(root, 0.26, 0.14, 0.07, blackAero, [s * hw * 0.72, 0.29, -hl * 0.95], [0, s * 0.15, 0], false)
    box(root, 0.10, 0.06, L * 0.44, blackAero, [s * hw * 0.96, 0.17, 0], [0, 0, 0], false)
  })
  box(root, W * 0.96, 0.045, 0.22, blackAero, [0, 0.15, -hl * 0.94], [0, 0, 0], true)
  box(root, W * 0.48, 0.19, 0.08, blackAero, [0, 0.31, -hl * 0.98], [0.1, 0, 0], false)
  addMBadge(root, [0, 0.48, -hl * 0.96], Math.PI / 2 * 0 + 0, 0.8)
  addCLamps(root, hw * 0.68, 0.50, -hl * 0.93, 0xf8fafc, 0.34, 0.09, false)

  // Raised GT rear wing on twin struts + quad exhausts + full diffuser
  box(root, W * 0.88, 0.042, 0.26, blackAero, [0, H * 0.86, hl * 0.88], [0.10, 0, 0], true)
  mirrorPair(root, (s) => {
    box(root, 0.036, 0.17, 0.14, blackAero, [s * hw * 0.44, H * 0.76, hl * 0.86], [-0.18, 0, 0], false)
    box(root, 0.025, 0.12, 0.28, blackAero, [s * hw * 0.88, H * 0.86, hl * 0.88], [0, 0, 0], false)
  })
  box(root, W * 0.86, 0.15, 0.09, blackAero, [0, 0.22, hl * 0.95], [0, 0, 0], false)
  addCLamps(root, hw * 0.68, 0.68, hl * 0.94, 0xef4444, 0.34, 0.10, true)
  addExhaustTips(root, hw * 0.55, 0.21, hl * 0.97, true)
  addPlate(root, [0, 0.28, -hl * 0.995], Math.PI)
  addPlate(root, [0, 0.48, hl * 0.97], 0)

  addSideMirrors(root, hw * 0.94, 0.72, -hl * 0.18, bodyColor)
  addDoorHandles(root, hw * 0.97, 0.60, 0.04, null, 0x11151d)

  for (const z of [wzF, wzR]) {
    const front = z < 0
    for (const s of [-1, 1]) {
      const wx = s * hw * 0.86
      const wWidth = front ? 0.25 : 0.29
      addWheelWell(root, wx, wr, z, wr, wWidth)
      addWheel(root, spinners, steerPivots, {
        x: wx, r: wr, z, w: wWidth, front, style: 'multi', rimColor: 0x4b5563, caliperColor: 0xdc2626
      }, lowDetail)
    }
  }
}

function buildCompactSUV (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 2.38
  const L = spec.length ?? 4.75
  const H = spec.height ?? 1.78
  const hw = W / 2
  const hl = L / 2
  const wr = H * 0.235
  const wzF = -L * 0.31
  const wzR = L * 0.30
  const bodyColor = spec.color ?? 0x5d634c

  const paintMat = mat(bodyColor, 0.34, 0.26)
  const cladMat = mat(0x1b2026, 0.74, 0.08)
  const skidMat = mat(0xb8c0c8, 0.30, 0.72)
  const glassMat = mat(0x1c2836, 0.08, 0.32, { transparent: true, opacity: 0.72 })

  // High ground-clearance SUV body
  const lowerGeo = buildProfileGeometry([
    [hl * 0.96, 0.26], [hl * 0.99, 0.54], [hl * 0.90, 0.88],
    [hl * 0.44, 0.98], [-hl * 0.90, 1.02], [-hl * 0.98, 0.62],
    [-hl * 0.95, 0.28], [0, 0.26]
  ], W * 0.95, { tumbleStartY: 0.80, tumbleEndY: 1.04, topFactor: 0.94, halfLen: hl, noseRound: 0.14, tailRound: 0.12 })
  addMesh(root, lowerGeo, paintMat)

  const upperGeo = buildProfileGeometry([
    [hl * 0.44, 0.95], [hl * 0.08, H * 0.97], [-hl * 0.68, H * 0.96],
    [-hl * 0.90, 0.98], [-hl * 0.84, 0.92]
  ], W * 0.86, { bevelSize: 0.03, bevelThickness: 0.05, tumbleStartY: 0.95, tumbleEndY: H, topFactor: 0.80, halfLen: hl, noseRound: 0.10, tailRound: 0.10 })
  addMesh(root, upperGeo, glassMat)

  const roofGeo = buildProfileGeometry([
    [hl * 0.08, H * 0.93], [-hl * 0.68, H * 0.93], [-hl * 0.74, H * 0.98], [hl * 0.04, H * 0.98]
  ], W * 0.72, { bevelSize: 0.02, bevelThickness: 0.03, halfLen: hl })
  addMesh(root, roofGeo, paintMat)

  // Matte-black wheel-arch cladding + rocker cladding + roof rails
  mirrorPair(root, (s) => {
    box(root, 0.08, 0.12, L * 0.42, cladMat, [s * hw * 0.94, 0.29, 0], [0, 0, 0], false)
    for (const z of [wzF, wzR]) {
      box(root, 0.08, 0.09, wr * 1.45, cladMat, [s * hw * 0.94, wr * 2.02, z], [0, 0, 0], false)
      box(root, 0.08, wr * 0.85, 0.10, cladMat, [s * hw * 0.94, wr * 1.50, z - wr * 0.82], [-0.4, 0, 0], false)
      box(root, 0.08, wr * 0.85, 0.10, cladMat, [s * hw * 0.94, wr * 1.50, z + wr * 0.82], [0.4, 0, 0], false)
    }
    box(root, 0.055, 0.07, L * 0.42, cladMat, [s * hw * 0.62, H + 0.015, -hl * 0.24], [0, 0, 0], false)
    // 4-dot LED matrix fog pod
    for (const dy of [-0.03, 0.03]) {
      for (const dx of [-0.03, 0.03]) {
        box(root, 0.036, 0.036, 0.04, mat(0xf8fafc, 0.1, 0.1, { emissive: 0xe0f2fe, emissiveIntensity: 1.4 }), [s * hw * 0.70 + dx, 0.44 + dy, -hl * 0.97], [0, 0, 0], false)
      }
    }
  })

  // Grille + Pagoda emblem + front/rear silver skid plates
  box(root, W * 0.56, 0.34, 0.09, cladMat, [0, 0.62, -hl * 0.97], [0.05, 0, 0], false)
  addPagodaBadge(root, [0, 0.58, -hl * 1.015], 0, 1.15)
  addCLamps(root, hw * 0.68, 0.78, -hl * 0.93, 0xf8fafc, 0.32, 0.13, false)
  box(root, W * 0.66, 0.14, 0.11, skidMat, [0, 0.28, -hl * 0.96], [-0.25, 0, 0], false)
  box(root, W * 0.68, 0.15, 0.10, skidMat, [0, 0.29, hl * 0.96], [0.22, 0, 0], false)
  addCLamps(root, hw * 0.68, 0.92, hl * 0.94, 0xef4444, 0.32, 0.14, true)
  addPagodaBadge(root, [0, 0.88, hl * 0.97], Math.PI, 0.9)
  addPlate(root, [0, 0.44, -hl * 0.995], Math.PI)
  addPlate(root, [0, 0.64, hl * 0.97], 0)
  addSharkFin(root, H * 0.98, hl * 0.44, bodyColor)

  addSideMirrors(root, hw * 0.93, 0.98, -hl * 0.18, 0x1b2026)
  addDoorHandles(root, hw * 0.95, 0.84, -hl * 0.04, hl * 0.28, bodyColor)

  for (const z of [wzF, wzR]) {
    const front = z < 0
    for (const s of [-1, 1]) {
      const wx = s * hw * 0.85
      addWheelWell(root, wx, wr, z, wr, 0.27)
      addWheel(root, spinners, steerPivots, {
        x: wx, r: wr, z, w: 0.26, front, style: 'offroad', rimColor: 0x3b424d
      }, lowDetail)
    }
  }
}

function buildPickupTruck (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 2.44
  const L = spec.length ?? 5.45
  const H = spec.height ?? 1.92
  const hw = W / 2
  const hl = L / 2
  const wr = H * 0.23
  const wzF = -L * 0.31
  const wzR = L * 0.30
  const bodyColor = spec.color ?? 0xc2ab8b

  const paintMat = mat(bodyColor, 0.36, 0.14)
  const blackTrim = mat(0x181c22, 0.72, 0.10)
  const linerMat = mat(0x13161b, 0.88, 0.05)
  const skidMat = mat(0xb6bec6, 0.30, 0.72)
  const glassMat = mat(0x1b2736, 0.08, 0.34, { transparent: true, opacity: 0.72 })

  // Front hood & 4-door crew cab
  const cabGeo = buildProfileGeometry([
    [hl * 0.96, 0.30], [hl * 0.99, 0.58], [hl * 0.92, 0.98],
    [hl * 0.44, 1.08], [-hl * 0.16, 1.08], [-hl * 0.18, 0.30]
  ], W * 0.93, { tumbleStartY: 0.86, tumbleEndY: 1.08, topFactor: 0.95, halfLen: hl, noseRound: 0.14, tailRound: 0 })
  addMesh(root, cabGeo, paintMat)

  const greenhouseGeo = buildProfileGeometry([
    [hl * 0.44, 1.04], [hl * 0.10, H * 0.97], [-hl * 0.12, H * 0.97],
    [-hl * 0.16, 1.04]
  ], W * 0.84, { bevelSize: 0.025, bevelThickness: 0.045, tumbleStartY: 1.04, tumbleEndY: H, topFactor: 0.82, halfLen: hl, noseRound: 0.08, tailRound: 0 })
  addMesh(root, greenhouseGeo, glassMat)

  const cabRoofGeo = buildProfileGeometry([
    [hl * 0.10, H * 0.92], [-hl * 0.12, H * 0.92], [-hl * 0.15, H * 0.98], [hl * 0.07, H * 0.98]
  ], W * 0.72, { bevelSize: 0.02, bevelThickness: 0.03, halfLen: hl })
  addMesh(root, cabRoofGeo, paintMat)

  // Framed rear cab C-pillars, recessed dark rear glass window & high-mount 3rd brake light
  mirrorPair(root, (s) => {
    box(root, 0.18, 0.76, 0.12, paintMat, [s * hw * 0.68, 1.44, hl * 0.145], [-0.08, 0, s * -0.06], true)
  })
  box(root, W * 0.62, 0.48, 0.04, blackTrim, [0, 1.44, hl * 0.158], [-0.08, 0, 0], false)
  box(root, W * 0.56, 0.42, 0.05, glassMat, [0, 1.44, hl * 0.165], [-0.08, 0, 0], false)
  box(root, W * 0.20, 0.036, 0.04, mat(0xef4444, 0.12, 0.1, { emissive: 0xef4444, emissiveIntensity: 1.5 }), [0, H * 0.94, hl * 0.172], [0, 0, 0], false)

  // Open rear pickup cargo bed (left wall, right wall, tailgate, ribbed dark bed liner floor)
  const bedZ0 = hl * 0.21
  const bedZ1 = hl * 0.96
  const bedLen = bedZ1 - bedZ0
  const bedCenterZ = (bedZ0 + bedZ1) / 2
  const wallX = hw * 0.84
  box(root, W * 0.90, 0.16, bedLen, linerMat, [0, 0.48, bedCenterZ], [0, 0, 0], true)
  mirrorPair(root, (s) => {
    box(root, 0.16, 0.62, bedLen, paintMat, [s * wallX, 0.78, bedCenterZ], [0, 0, 0], true)
    box(root, 0.17, 0.045, bedLen, blackTrim, [s * wallX, 1.09, bedCenterZ], [0, 0, 0], false)
    // Side running board step bar
    box(root, 0.16, 0.045, L * 0.36, blackTrim, [s * hw * 0.99, 0.34, -hl * 0.04], [0, 0, 0], true)
    // Roof rails on crew cab
    box(root, 0.05, 0.06, L * 0.22, blackTrim, [s * hw * 0.62, H + 0.015, hl * 0.01], [0, 0, 0], false)
    // Bolted fender flares
    for (const z of [wzF, wzR]) {
      box(root, 0.11, 0.09, wr * 1.52, blackTrim, [s * hw * 0.95, wr * 2.08, z], [0, 0, 0], false)
      box(root, 0.11, wr * 0.90, 0.11, blackTrim, [s * hw * 0.95, wr * 1.54, z - wr * 0.84], [-0.36, 0, 0], false)
      box(root, 0.11, wr * 0.90, 0.11, blackTrim, [s * hw * 0.95, wr * 1.54, z + wr * 0.84], [0.36, 0, 0], false)
    }
    // Tubular sports rollbar behind cab + bed top bars
    cyl(root, 0.045, 0.045, 0.74, 10, blackTrim, [s * hw * 0.74, 1.44, hl * 0.24], [0.10, 0, 0], true)
    cyl(root, 0.042, 0.042, 0.82, 10, blackTrim, [s * hw * 0.74, 1.32, hl * 0.44], [-0.62, 0, 0], true)
  })
  // Top cross hoop of sports rollbar + ribbed bed liner ridges
  cyl(root, 0.045, 0.045, W * 0.74, 10, blackTrim, [0, 1.79, hl * 0.21], [0, 0, Math.PI / 2], true)
  for (let i = -3; i <= 3; i++) {
    box(root, 0.04, 0.025, bedLen * 0.88, mat(0x20252d, 0.8, 0.1), [i * 0.18, 0.57, bedCenterZ], [0, 0, 0], false)
  }

  // Tailgate + rear black bumper + front grill + skid plate
  box(root, W * 0.92, 0.62, 0.14, paintMat, [0, 0.78, bedZ1 - 0.04], [0, 0, 0], true)
  box(root, W * 0.94, 0.18, 0.18, blackTrim, [0, 0.36, hl * 0.96], [0, 0, 0], true)
  box(root, W * 0.60, 0.38, 0.09, blackTrim, [0, 0.72, -hl * 0.97], [0.04, 0, 0], false)
  box(root, W * 0.90, 0.18, 0.15, blackTrim, [0, 0.42, -hl * 0.96], [0, 0, 0], true)
  box(root, W * 0.64, 0.15, 0.12, skidMat, [0, 0.30, -hl * 0.97], [-0.25, 0, 0], false)

  addPagodaBadge(root, [0, 0.74, -hl * 1.02], 0, 1.25)
  addPagodaBadge(root, [0, 0.74, bedZ1 + 0.04], Math.PI, 1.15, blackTrim)
  addCLamps(root, hw * 0.70, 0.86, -hl * 0.93, 0xf8fafc, 0.32, 0.13, false)
  addCLamps(root, hw * 0.74, 0.78, bedZ1 + 0.02, 0xef4444, 0.14, 0.30, true)
  addPlate(root, [0, 0.45, -hl * 1.02], Math.PI, '#11161f', '#f8fafc', '#eab308')
  addPlate(root, [0, 0.38, hl * 1.02], 0, '#11161f', '#f8fafc', '#eab308')

  addSideMirrors(root, hw * 0.92, 1.14, -hl * 0.16, 0x181c22)
  addDoorHandles(root, hw * 0.93, 0.95, -hl * 0.06, hl * 0.08, 0x181c22)

  for (const z of [wzF, wzR]) {
    const front = z < 0
    for (const s of [-1, 1]) {
      const wx = s * hw * 0.86
      addWheelWell(root, wx, wr, z, wr, 0.29)
      addWheel(root, spinners, steerPivots, {
        x: wx, r: wr, z, w: 0.28, front, style: 'offroad', rimColor: 0x262b33
      }, lowDetail)
    }
  }
}

function buildCityTaxi (root, spec, spinners, steerPivots, lowDetail) {
  const taxiYellow = spec.color ?? 0xf5b816
  buildUrbanSedan(root, { ...spec, color: taxiYellow }, spinners, steerPivots, lowDetail)
  const W = spec.width ?? 2.22
  const L = spec.length ?? 4.62
  const H = spec.height ?? 1.56
  const hw = W / 2
  const hl = L / 2

  // Illuminated yellow TAXI sign on roof
  box(root, 0.62, 0.05, 0.26, mat(0x16191f, 0.5, 0.2), [0, H + 0.01, -hl * 0.12], [0, 0, 0], true)
  box(root, 0.56, 0.17, 0.20, sideGraphicMaterial('taxiSign'), [0, H + 0.11, -hl * 0.12], [0, 0, 0], true)

  // Door checkerboard + TAXI MANDALAY + Pagoda decals
  const decalMat = sideGraphicMaterial('taxi')
  mirrorPair(root, (s) => {
    box(root, 0.025, 0.34, L * 0.42, decalMat, [s * hw * 0.94, 0.56, hl * 0.04], [0, s < 0 ? Math.PI : 0, 0], false)
  })
  // Override front & rear plates to white plates
  addPlate(root, [0, 0.34, -hl * 0.995], Math.PI, '#f8fafc', '#0f172a', '#475569')
  addPlate(root, [0, 0.58, hl * 0.975], 0, '#f8fafc', '#0f172a', '#475569')
}

function buildEV (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 2.20
  const L = spec.length ?? 4.34
  const H = spec.height ?? 1.55
  const hw = W / 2
  const hl = L / 2
  const wr = H * 0.24
  const wzF = -L * 0.31
  const wzR = L * 0.30
  const pearlWhite = spec.color ?? 0xf1f5f9
  const cyanGlow = 0x38bdf8

  const whiteMat = mat(pearlWhite, 0.20, 0.22)
  const blackRoof = mat(0x10141c, 0.12, 0.45)
  const cyanMat = mat(cyanGlow, 0.10, 0.10, { emissive: cyanGlow, emissiveIntensity: 1.7 })
  const glassMat = mat(0x162230, 0.06, 0.40, { transparent: true, opacity: 0.78 })

  const lowerGeo = buildProfileGeometry([
    [hl * 0.97, 0.20], [hl * 1.00, 0.40], [hl * 0.92, 0.68],
    [hl * 0.46, 0.80], [hl * 0.05, 0.90], [-hl * 0.86, 0.94],
    [-hl * 0.97, 0.58], [-hl * 0.94, 0.21], [0, 0.20]
  ], W * 0.96, { tumbleStartY: 0.68, tumbleEndY: 0.94, topFactor: 0.94, halfLen: hl, noseRound: 0.18, tailRound: 0.14 })
  addMesh(root, lowerGeo, whiteMat)

  const upperGeo = buildProfileGeometry([
    [hl * 0.46, 0.78], [hl * 0.04, H * 0.97], [-hl * 0.60, H * 0.97],
    [-hl * 0.88, 0.92], [-hl * 0.82, 0.76]
  ], W * 0.86, { bevelSize: 0.03, bevelThickness: 0.05, tumbleStartY: 0.78, tumbleEndY: H, topFactor: 0.78, halfLen: hl, noseRound: 0.12, tailRound: 0.12 })
  addMesh(root, upperGeo, glassMat)

  const roofGeo = buildProfileGeometry([
    [hl * 0.06, H * 0.93], [-hl * 0.62, H * 0.93], [-hl * 0.68, H * 0.985], [hl * 0.02, H * 0.985]
  ], W * 0.70, { bevelSize: 0.02, bevelThickness: 0.03, halfLen: hl })
  addMesh(root, roofGeo, blackRoof)

  // Grille-free nose with glowing cyan LED M + swept cyan headlights
  addMBadge(root, [0, 0.52, -hl * 0.99], 0, 1.10, cyanMat)
  addCLamps(root, hw * 0.68, 0.61, -hl * 0.94, cyanGlow, 0.34, 0.09, false)
  // Glowing cyan LED lines along front chin, lower side skirts, and rear diffuser
  box(root, W * 0.76, 0.032, 0.08, cyanMat, [0, 0.22, -hl * 0.96], [0, 0, 0], false)
  box(root, W * 0.74, 0.032, 0.08, cyanMat, [0, 0.24, hl * 0.96], [0, 0, 0], false)
  mirrorPair(root, (s) => {
    box(root, 0.045, 0.034, L * 0.42, cyanMat, [s * hw * 0.96, 0.21, 0], [0, 0, 0], false)
    box(root, 0.036, 0.075, L * 0.44, blackRoof, [s * hw * 0.95, 0.19, 0], [0, 0, 0], false)
  })
  addFullRearBar(root, hw, 0.86, hl * 0.95)
  addPlate(root, [0, 0.36, -hl * 0.99], Math.PI, '#0f172a', '#38bdf8', '#38bdf8')
  addPlate(root, [0, 0.56, hl * 0.97], 0, '#0f172a', '#38bdf8', '#38bdf8')

  addSideMirrors(root, hw * 0.92, 0.85, -hl * 0.20, 0x10141c, cyanGlow)
  addDoorHandles(root, hw * 0.95, 0.72, -hl * 0.04, hl * 0.26, pearlWhite)

  for (const z of [wzF, wzR]) {
    const front = z < 0
    for (const s of [-1, 1]) {
      const wx = s * hw * 0.85
      addWheelWell(root, wx, wr, z, wr, 0.24)
      addWheel(root, spinners, steerPivots, {
        x: wx, r: wr, z, w: 0.23, front, style: 'blade5', rimColor: 0xe2e8f0
      }, lowDetail)
    }
  }
}

function buildLuxurySedan (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 2.36
  const L = spec.length ?? 5.38
  const H = spec.height ?? 1.54
  const hw = W / 2
  const hl = L / 2
  const wr = H * 0.24
  const wzF = -L * 0.31
  const wzR = L * 0.31
  const bodyColor = spec.color ?? 0x12151c

  const paintMat = mat(bodyColor, 0.16, 0.62)
  const chromeMat = mat(0xf8fafc, 0.10, 0.94)
  const goldMat = mat(0xd4af37, 0.20, 0.88)
  const tanLeather = mat(0xc8a986, 0.62, 0.05)
  const glassMat = mat(0x16212c, 0.05, 0.38, { transparent: true, opacity: 0.62 })

  // Long wheelbase 3-box flagship body
  const lowerGeo = buildProfileGeometry([
    [hl * 0.97, 0.18], [hl * 0.99, 0.44], [hl * 0.95, 0.75],
    [hl * 0.36, 0.86], [-hl * 0.64, 0.90], [-hl * 0.96, 0.84],
    [-hl * 0.98, 0.46], [-hl * 0.95, 0.20], [0, 0.18]
  ], W * 0.96, { tumbleStartY: 0.70, tumbleEndY: 0.92, topFactor: 0.94, halfLen: hl, noseRound: 0.12, tailRound: 0.12 })
  addMesh(root, lowerGeo, paintMat)

  const upperGeo = buildProfileGeometry([
    [hl * 0.36, 0.82], [0, H * 0.97], [-hl * 0.56, H * 0.96],
    [-hl * 0.74, 0.86], [-hl * 0.66, 0.80]
  ], W * 0.86, { bevelSize: 0.025, bevelThickness: 0.045, tumbleStartY: 0.82, tumbleEndY: H, topFactor: 0.80, halfLen: hl, noseRound: 0.08, tailRound: 0.08 })
  addMesh(root, upperGeo, glassMat)

  // Twin-panel panoramic sunroof framing visible tan leather luxury seats!
  box(root, W * 0.68, 0.04, L * 0.44, paintMat, [0, H * 0.96, -hl * 0.24], [0, 0, 0], true)
  box(root, W * 0.62, 0.05, L * 0.38, glassMat, [0, H * 0.97, -hl * 0.24], [0, 0, 0], false)
  box(root, W * 0.64, 0.04, 0.08, paintMat, [0, H * 0.975, -hl * 0.24], [0, 0, 0], false)
  // Tan interior seats visible under panoramic glass
  mirrorPair(root, (s) => {
    box(root, 0.42, 0.36, 0.44, tanLeather, [s * 0.34, 0.98, -hl * 0.04], [-0.15, 0, 0], false)
    box(root, 0.44, 0.40, 0.46, tanLeather, [s * 0.34, 1.02, hl * 0.24], [-0.15, 0, 0], false)
  })
  box(root, 0.24, 0.18, 0.76, tanLeather, [0, 0.88, hl * 0.08], [0, 0, 0], false)

  // Waterfall vertical chrome grille + Golden 3D Mandalay Pagoda hood ornament
  box(root, W * 0.52, 0.44, 0.08, chromeMat, [0, 0.49, -hl * 0.985], [0, 0, 0], false)
  const slats = lowDetail ? 7 : 11
  for (let i = 0; i < slats; i++) {
    const gx = -W * 0.22 + (i / (slats - 1)) * (W * 0.44)
    const slatMat = i === Math.floor(slats / 2) ? goldMat : mat(0x0c0e13, 0.4, 0.2)
    box(root, 0.018, 0.38, 0.095, slatMat, [gx, 0.49, -hl * 0.99], [0, 0, 0], false)
  }
  addPagodaBadge(root, [0, 0.77, -hl * 0.90], 0, 1.05, goldMat)
  addPagodaBadge(root, [0, 0.83, hl * 0.96], Math.PI, 0.85, goldMat)

  // Triple-projector LED headlights + wide chrome B-pillars + chrome lower rocker & window trim
  mirrorPair(root, (s) => {
    box(root, 0.36, 0.11, 0.06, mat(0x11151c, 0.2, 0.4), [s * hw * 0.68, 0.64, -hl * 0.95], [0, s * 0.10, 0], false)
    for (let k = 0; k < 3; k++) {
      box(root, 0.075, 0.055, 0.07, mat(0xf8fafc, 0.1, 0.1, { emissive: 0xe0f2fe, emissiveIntensity: 1.5 }), [s * hw * 0.56 + s * k * 0.10, 0.64, -hl * 0.955], [0, 0, 0], false)
    }
    // Wide chrome B-pillar & rocker molding
    box(root, 0.032, 0.48, 0.20, chromeMat, [s * hw * 0.82, 1.18, hl * 0.02], [0, 0, -s * 0.18], false)
    box(root, 0.04, 0.048, L * 0.44, chromeMat, [s * hw * 0.95, 0.23, 0], [0, 0, 0], false)
    box(root, 0.32, 0.024, 0.07, chromeMat, [s * hw * 0.64, 0.27, -hl * 0.97], [0, 0, 0], false)
  })

  addFullRearBar(root, hw, 0.72, hl * 0.95)
  addExhaustTips(root, hw * 0.56, 0.22, hl * 0.97, false)
  addPlate(root, [0, 0.34, -hl * 1.01], Math.PI, '#0f172a', '#fde68a', '#d4af37')
  addPlate(root, [0, 0.54, hl * 0.97], 0, '#0f172a', '#fde68a', '#d4af37')

  addSideMirrors(root, hw * 0.94, 0.88, -hl * 0.14, bodyColor, 0xe2e8f0)
  addDoorHandles(root, hw * 0.96, 0.76, -hl * 0.04, hl * 0.28, 0xe2e8f0)

  for (const z of [wzF, wzR]) {
    const front = z < 0
    for (const s of [-1, 1]) {
      const wx = s * hw * 0.86
      addWheelWell(root, wx, wr, z, wr, 0.26)
      addWheel(root, spinners, steerPivots, {
        x: wx, r: wr, z, w: 0.25, front, style: 'multi', rimColor: 0xe2e8f0
      }, lowDetail)
    }
  }
}

function buildTukTuk (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 1.54
  const L = spec.length ?? 2.95
  const H = spec.height ?? 1.82
  const hw = W / 2
  const hl = L / 2
  const wr = 0.27
  const wzF = -hl * 0.72
  const wzR = hl * 0.60

  const greenMat = mat(spec.color ?? 0x1e5b33, 0.38, 0.14)
  const creamMat = mat(0xead8b1, 0.36, 0.10)
  const canopyMat = mat(0x216339, 0.76, 0.04)
  const frameMat = mat(0x16191f, 0.50, 0.35)
  const chromeMat = mat(0xe2e8f0, 0.16, 0.88)
  const glassMat = mat(0x1e2c3a, 0.08, 0.30, { transparent: true, opacity: 0.55 })

  // Chassis floor + lower Mandalay Green nose cowl + Cream upper windshield cowl
  box(root, W * 0.86, 0.12, L * 0.66, frameMat, [0, 0.28, hl * 0.14], [0, 0, 0], true)
  const noseGeo = buildProfileGeometry([
    [hl * 0.90, 0.42], [hl * 0.96, 0.62], [hl * 0.80, 0.90],
    [hl * 0.44, 0.94], [hl * 0.38, 0.34]
  ], W * 0.76, { bevelSize: 0.03, bevelThickness: 0.05, tumbleStartY: 0.55, tumbleEndY: 0.94, topFactor: 0.78, halfLen: hl, noseRound: 0.22, tailRound: 0 })
  addMesh(root, noseGeo, greenMat)

  const cowlGeo = buildProfileGeometry([
    [hl * 0.76, 0.86], [hl * 0.54, 1.56], [hl * 0.34, 1.62],
    [hl * 0.36, 0.86]
  ], W * 0.72, { bevelSize: 0.025, bevelThickness: 0.04, tumbleStartY: 0.90, tumbleEndY: 1.62, topFactor: 0.82, halfLen: hl, noseRound: 0.16, tailRound: 0 })
  addMesh(root, cowlGeo, creamMat)

  // Front windshield glass + wiper + marigold garland inside
  box(root, W * 0.64, 0.52, 0.04, glassMat, [0, 1.24, -hl * 0.59], [0.30, 0, 0], false)
  box(root, 0.32, 0.018, 0.03, frameMat, [0.08, 1.12, -hl * 0.62], [0, 0, 0.52], false)
  cyl(root, 0.03, 0.03, 0.16, 6, mat(0xf59e0b, 0.6, 0.05), [0, 1.38, -hl * 0.52], [0, 0, 0], false)

  // Rear passenger tub & side pagoda artwork panels
  box(root, W * 0.88, 0.44, L * 0.32, greenMat, [0, 0.50, hl * 0.62], [0, 0, 0], true)
  box(root, W * 0.86, 0.26, L * 0.32, creamMat, [0, 0.84, hl * 0.62], [0, 0, 0], true)
  box(root, W * 0.84, 0.44, 0.12, greenMat, [0, 0.50, hl * 0.88], [0, 0, 0], true)
  box(root, W * 0.84, 0.26, 0.10, creamMat, [0, 0.84, hl * 0.88], [0, 0, 0], true)

  const tukSideMat = sideGraphicMaterial('tuktuk')
  mirrorPair(root, (s) => {
    box(root, 0.024, 0.42, L * 0.36, tukSideMat, [s * hw * 0.88, 0.66, hl * 0.54], [0, s < 0 ? Math.PI : 0, 0], false)
    // Open passenger grab rails & canopy vertical struts
    cyl(root, 0.02, 0.02, 0.88, 8, frameMat, [s * hw * 0.78, 1.34, hl * 0.02], [0, 0, 0], false)
    cyl(root, 0.02, 0.02, 0.84, 8, frameMat, [s * hw * 0.78, 1.32, hl * 0.86], [0, 0, 0], false)
    box(root, 0.028, 0.028, 0.62, chromeMat, [s * hw * 0.84, 0.98, hl * 0.48], [0, 0, 0], false)
    cyl(root, 0.015, 0.015, 0.24, 6, chromeMat, [s * hw * 0.84, 0.86, hl * 0.22], [0, 0, 0], false)
    cyl(root, 0.015, 0.015, 0.24, 6, chromeMat, [s * hw * 0.84, 0.86, hl * 0.74], [0, 0, 0], false)
    // Side fenders over rear wheels
    box(root, 0.14, 0.12, wr * 1.85, greenMat, [s * hw * 0.88, wr * 1.65, wzR], [0, 0, 0], false)
    // Round chrome headlights & amber side blinkers
    cyl(root, 0.085, 0.085, 0.07, 12, chromeMat, [s * hw * 0.42, 0.82, -hl * 0.83], [Math.PI / 2, 0, 0], false)
    cyl(root, 0.068, 0.068, 0.08, 12, mat(0xfef3c7, 0.1, 0.1, { emissive: 0xfef3c7, emissiveIntensity: 1.5 }), [s * hw * 0.42, 0.82, -hl * 0.835], [Math.PI / 2, 0, 0], false)
    box(root, 0.08, 0.06, 0.07, mat(0xf59e0b, 0.2, 0.1, { emissive: 0xf59e0b, emissiveIntensity: 1.2 }), [s * hw * 0.62, 0.78, -hl * 0.78], [0, 0, 0], false)
    // Rear tail lamps
    box(root, 0.11, 0.13, 0.05, mat(0xef4444, 0.2, 0.1, { emissive: 0xef4444, emissiveIntensity: 1.3 }), [s * hw * 0.66, 0.68, hl * 0.94], [0, 0, 0], false)
  })

  // Ribbed Green Canopy Roof + Cream edge trim
  box(root, W * 0.84, 0.11, L * 0.68, canopyMat, [0, H * 0.94, hl * 0.22], [0.02, 0, 0], true)
  box(root, W * 0.86, 0.04, L * 0.70, creamMat, [0, H * 0.89, hl * 0.22], [0.02, 0, 0], false)
  for (let i = -2; i <= 2; i++) {
    box(root, W * 0.85, 0.025, 0.04, greenMat, [0, H * 0.99, hl * 0.22 + i * 0.34], [0, 0, 0], false)
  }

  // Two-tone green/cream driver & rear passenger seats + handlebars
  box(root, W * 0.44, 0.14, 0.40, greenMat, [0, 0.54, -hl * 0.10], [0, 0, 0], true)
  box(root, W * 0.44, 0.34, 0.12, creamMat, [0, 0.74, hl * 0.06], [-0.15, 0, 0], true)
  box(root, W * 0.74, 0.14, 0.44, greenMat, [0, 0.56, hl * 0.66], [0, 0, 0], true)
  box(root, W * 0.74, 0.36, 0.14, creamMat, [0, 0.78, hl * 0.82], [-0.14, 0, 0], true)
  cyl(root, 0.022, 0.022, 0.52, 8, frameMat, [0, 0.92, -hl * 0.40], [0, 0, Math.PI / 2], false)

  addPlate(root, [0, 0.84, -hl * 0.88], Math.PI, '#facc15', '#11151d', '#b45309', 0.82)
  addPlate(root, [0, 0.56, hl * 0.95], 0, '#facc15', '#11151d', '#b45309', 0.82)
  addSideMirrors(root, hw * 0.80, 1.32, -hl * 0.52, 0x16191f)

  // True 3-wheel configuration: 1 steered centered front wheel + 2 rear wheels
  addWheel(root, spinners, steerPivots, {
    x: 0, r: wr, z: wzF, w: 0.17, front: true, centerFenderColor: 0x1e5b33, style: 'steel', rimColor: 0xcbd5e1
  }, lowDetail)
  for (const s of [-1, 1]) {
    addWheel(root, spinners, steerPivots, {
      x: s * hw * 0.82, r: wr, z: wzR, w: 0.19, front: false, style: 'steel', rimColor: 0xcbd5e1
    }, lowDetail)
  }
}

function buildDeliveryVan (root, spec, spinners, steerPivots, lowDetail) {
  const W = spec.width ?? 2.46
  const L = spec.length ?? 5.90
  const H = spec.height ?? 2.74
  const hw = W / 2
  const hl = L / 2
  const wr = 0.41
  const wzF = -hl * 0.56
  const wzR = hl * 0.54

  const whiteMat = mat(spec.color ?? 0xf8fafc, 0.24, 0.16)
  const orangeMat = mat(0xf97316, 0.28, 0.15)
  const darkTrim = mat(0x161a20, 0.65, 0.12)
  const steelMat = mat(0xcbd5e1, 0.30, 0.72)
  const glassMat = mat(0x1b2838, 0.08, 0.35, { transparent: true, opacity: 0.72 })

  // Cab-over commercial forward cab
  const cabGeo = buildProfileGeometry([
    [hl * 0.97, 0.34], [hl * 0.99, 0.84], [hl * 0.86, 1.30],
    [hl * 0.68, H * 0.78], [hl * 0.32, H * 0.84], [hl * 0.28, 0.34]
  ], W * 0.90, { tumbleStartY: 1.26, tumbleEndY: H * 0.85, topFactor: 0.88, halfLen: hl, noseRound: 0.10, tailRound: 0 })
  addMesh(root, cabGeo, whiteMat)

  // Large cab-over windshield & orange door swoop stripe
  box(root, W * 0.82, 0.66, 0.06, glassMat, [0, 1.62, -hl * 0.76], [0.22, 0, 0], false)
  mirrorPair(root, (s) => {
    box(root, 0.03, 0.52, 0.68, glassMat, [s * hw * 0.88, 1.60, -hl * 0.50], [0, 0, 0], false)
    box(root, 0.032, 0.14, 0.82, orangeMat, [s * hw * 0.91, 0.96, -hl * 0.54], [-0.12, 0, 0], false)
    // Lower side under-run rail & amber clearance lamp
    box(root, 0.08, 0.14, L * 0.26, darkTrim, [s * hw * 0.88, 0.44, 0.10], [0, 0, 0], false)
    box(root, 0.04, 0.05, 0.10, orangeMat, [s * hw * 0.98, 0.82, hl * 0.18], [0, 0, 0], false)
  })

  // Black front cab grille + Pagoda badge + bumper with orange lower lip
  box(root, W * 0.76, 0.28, 0.08, darkTrim, [0, 1.05, -hl * 0.94], [0, 0, 0], false)
  addPagodaBadge(root, [0, 1.04, -hl * 0.99], 0, 1.20)
  box(root, W * 0.92, 0.28, 0.14, darkTrim, [0, 0.52, -hl * 0.96], [0, 0, 0], true)
  box(root, W * 0.78, 0.075, 0.15, orangeMat, [0, 0.36, -hl * 0.965], [0, 0, 0], false)
  addCLamps(root, hw * 0.72, 0.72, -hl * 0.96, 0xf8fafc, 0.28, 0.14, false)
  addPlate(root, [0, 0.54, -hl * 1.035], Math.PI, '#f8fafc', '#0f172a', '#f97316')

  // Tall insulated white cargo box compartment
  const boxCenterZ = hl * 0.34
  const boxLen = L * 0.64
  box(root, W * 0.98, H * 0.78, boxLen, whiteMat, [0, 0.52 + H * 0.39, boxCenterZ], [0, 0, 0], true)
  // Roof aero fairing bridging cab to tall box
  box(root, W * 0.78, 0.34, 0.76, whiteMat, [0, H * 0.88, -hl * 0.34], [0.42, 0, 0], true)
  // Bottom steel rub rail & twin rear doors + chrome lock bars
  box(root, W * 1.00, 0.08, boxLen + 0.04, steelMat, [0, 0.56, boxCenterZ], [0, 0, 0], false)
  const delivSide = sideGraphicMaterial('delivery')
  mirrorPair(root, (s) => {
    box(root, 0.03, H * 0.66, boxLen * 0.92, delivSide, [s * hw * 0.99, 0.56 + H * 0.39, boxCenterZ], [0, s < 0 ? Math.PI : 0, 0], false)
    // Rear chrome locking cam rods
    cyl(root, 0.018, 0.018, H * 0.72, 6, steelMat, [s * hw * 0.24, 0.56 + H * 0.39, hl * 0.99], [0, 0, 0], false)
    // Rear LED taillights
    box(root, 0.30, 0.11, 0.06, mat(0xef4444, 0.2, 0.1, { emissive: 0xef4444, emissiveIntensity: 1.3 }), [s * hw * 0.68, 0.42, hl * 0.99], [0, 0, 0], false)
  })
  box(root, W * 0.88, H * 0.66, 0.03, delivSide, [0, 0.58 + H * 0.39, hl * 0.985], [0, 0, 0], false)
  box(root, W * 0.98, 0.16, 0.16, darkTrim, [0, 0.40, hl * 0.98], [0, 0, 0], true)
  addPlate(root, [0, 0.42, hl * 1.06], 0, '#f8fafc', '#0f172a', '#f97316')

  addSideMirrors(root, hw * 0.90, 1.56, -hl * 0.66, 0x161a20, null, true)
  addDoorHandles(root, hw * 0.91, 1.12, -hl * 0.46, null, 0x161a20)

  for (const z of [wzF, wzR]) {
    const front = z < 0
    for (const s of [-1, 1]) {
      const wx = s * hw * 0.86
      addWheelWell(root, wx, wr, z, wr, 0.28)
      addWheel(root, spinners, steerPivots, {
        x: wx, r: wr, z, w: 0.27, front, style: 'steel', rimColor: 0xcbd5e1
      }, lowDetail)
    }
  }
}

export const CAR_DESIGN_CATALOG = Object.freeze([
  { id: 'compact',  label: 'Design 1 · Compact Hatchback',  color: 0x2f343c, width: 2.18, length: 4.22, height: 1.54 },
  { id: 'sedan',    label: 'Design 2 · Urban Sedan',        color: 0xa8b0ba, width: 2.24, length: 4.68, height: 1.50 },
  { id: 'sport',    label: 'Design 3 · Sport Coupe',        color: 0x16399e, roof: 0x11151d, width: 2.34, length: 4.78, height: 1.32 },
  { id: 'suv',      label: 'Design 4 · Compact SUV',        color: 0x5d634c, width: 2.38, length: 4.75, height: 1.78 },
  { id: 'pickup',   label: 'Design 5 · Pickup Truck',       color: 0xc2ab8b, width: 2.44, length: 5.45, height: 1.92 },
  { id: 'taxi',     label: 'Design 6 · City Taxi',          color: 0xf5b816, width: 2.22, length: 4.62, height: 1.56 },
  { id: 'ev',       label: 'Design 7 · Electric City Car',  color: 0xf1f5f9, width: 2.20, length: 4.34, height: 1.55 },
  { id: 'luxury',   label: 'Design 8 · Luxury Sedan',       color: 0x12151c, width: 2.36, length: 5.38, height: 1.54 },
  { id: 'tuktuk',   label: 'Design 9 · Urban Three-Wheeler',color: 0x1e5b33, width: 1.54, length: 2.95, height: 1.82 },
  { id: 'delivery', label: 'Design 10 · Delivery Van',      color: 0xf8fafc, width: 2.46, length: 5.90, height: 2.74 }
])

const BUILDERS = {
  compact: buildCompactHatchback,
  sedan: buildUrbanSedan,
  sport: buildSportCoupe,
  suv: buildCompactSUV,
  pickup: buildPickupTruck,
  taxi: buildCityTaxi,
  ev: buildEV,
  luxury: buildLuxurySedan,
  tuktuk: buildTukTuk,
  delivery: buildDeliveryVan,
  bus: buildDeliveryVan
}

export function createV91Model (parent, spec = {}, lowDetail = false) {
  const root = new THREE.Group()
  if (parent) parent.add(root)
  const wheelSpinners = []
  const frontSteerPivots = []
  const key = spec.id && BUILDERS[spec.id] ? spec.id : 'compact'
  const catalogId = key === 'bus' ? 'delivery' : key
  const baseSpec = CAR_DESIGN_CATALOG.find(c => c.id === catalogId) || CAR_DESIGN_CATALOG[0]
  const resolved = { ...baseSpec, ...spec, id: key }
  BUILDERS[key](root, resolved, wheelSpinners, frontSteerPivots, lowDetail)
  return { root, wheelSpinners, frontSteerPivots }
}

export function buildCarDesignById (id, parent, lowDetail = false) {
  const spec = CAR_DESIGN_CATALOG.find(c => c.id === id) || CAR_DESIGN_CATALOG[0]
  return createV91Model(parent, spec, lowDetail)
}
