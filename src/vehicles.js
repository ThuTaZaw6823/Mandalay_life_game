import * as THREE from 'three'
import { FLIGHT_RULES, syncLandingGear, smoothPlaneVelocity, planeTargetSpeedMph, advancePlaneTouchdown } from './v106-flight-rules.js' // ML_V106_FLIGHT_RULES // ML_V1061_SMOOTH_FLIGHT // ML_V1062_PLANE_SPEED // ML_V1063_ROLLING_LANDING
import { C, mat, piece, group } from './visual.js'
import {
  distance2,
  forward,
  turnYaw,
  clamp,
  sweptMove,
  vehicleBounds
} from './physics.js'
import { MOORINGS, makeRiverBoat } from './riverboats.js'
import { RIVER, MAP_HALF } from './world.js'
import { buildV10AircraftModel, createTrainerAircraft, createChinookAircraft, createMAIAirbus } from './aircraft-models.js'
import { createV91Model } from './v91-car-models.js'
import { TEA_SHOP_ANCHOR } from './shan-yoma/road.js'

function stick (parent, a, b, radius, color) {
  const va = new THREE.Vector3(...a),
    vb = new THREE.Vector3(...b),
    delta = vb.clone().sub(va)
  const mesh = piece(
    parent,
    'cylinder',
    color,
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    [radius, delta.length(), radius],
    { cast: true }
  )
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    delta.normalize()
  )
  return mesh
}

function latheBody (
  parent,
  points,
  color,
  position = [0, 0, 0],
  scale = [1, 1, 1],
  rot = [-Math.PI / 2, 0, 0],
  segments = 24
) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y))
  const geo = new THREE.LatheGeometry(vecs, segments)
  const mesh = new THREE.Mesh(
    geo,
    typeof color === 'number' ? mat(color) : color
  )
  mesh.position.set(...position)
  mesh.scale.set(...scale)
  mesh.rotation.set(...rot)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function sweptWing (
  parent,
  span,
  rootChord,
  tipChord,
  sweepBack,
  thickness,
  color,
  y = 1.4,
  z = 0,
  dihedral = 0.04
) {
  const shape = new THREE.Shape()
  shape.moveTo(0, rootChord * 0.5)
  shape.lineTo(span, rootChord * 0.5 - sweepBack)
  shape.lineTo(span, rootChord * 0.5 - sweepBack - tipChord)
  shape.lineTo(0, -rootChord * 0.5)
  shape.closePath()

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: 0.08,
    bevelSegments: 2
  })
  extrude.rotateX(-Math.PI / 2)

  const m =
    typeof color === 'number'
      ? mat(color, { roughness: 0.45, metalness: 0.15 })
      : color
  const rightWing = new THREE.Mesh(extrude, m)
  rightWing.position.set(0, y, z)
  rightWing.rotation.z = dihedral
  rightWing.castShadow = true
  rightWing.receiveShadow = true
  parent.add(rightWing)

  const leftWing = rightWing.clone()
  leftWing.scale.x = -1
  leftWing.rotation.z = -dihedral
  parent.add(leftWing)
  return { rightWing, leftWing }
}

function alloyWheel (
  parent,
  pos,
  rad = 0.52,
  width = 0.26,
  spokes = 5,
  rimColor = 0xd6dde0
) {
  const g = group(parent, ...pos)
  const tire = piece(
    g,
    'cylinder',
    0x1a1d20,
    [0, 0, 0],
    [rad * 2, width, rad * 2],
    { cast: true }
  )
  tire.rotation.z = Math.PI / 2
  const rim = piece(
    g,
    'cylinder',
    rimColor,
    [0, 0, 0],
    [rad * 1.42, width * 1.04, rad * 1.42]
  )
  rim.rotation.z = Math.PI / 2
  const hub = piece(
    g,
    'cylinder',
    0x262c32,
    [0, 0, 0],
    [rad * 0.48, width * 1.12, rad * 0.48]
  )
  hub.rotation.z = Math.PI / 2
  for (let i = 0; i < spokes; i++) {
    const a = (i * Math.PI * 2) / spokes
    const spoke = piece(
      g,
      'box',
      0x2f373e,
      [0, Math.cos(a) * rad * 0.35, Math.sin(a) * rad * 0.35],
      [width * 1.08, rad * 0.65, rad * 0.09]
    )
    spoke.rotation.x = a
  }
  return g
}

function spokedBikeWheel (parent, pos, rad = 0.72, width = 0.12) {
  const g = group(parent, ...pos)
  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(rad - width * 0.4, width * 0.55, 10, 28),
    mat(0x22252a, { roughness: 0.85 })
  )
  tire.rotation.y = Math.PI / 2
  tire.castShadow = true
  g.add(tire)

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(rad - width * 0.9, width * 0.25, 8, 28),
    mat(0x475569, { metalness: 0.6, roughness: 0.3 })
  )
  rim.rotation.y = Math.PI / 2
  g.add(rim)

  const disc = piece(
    g,
    'cylinder',
    0xcbd5e1,
    [width * 0.55, 0, 0],
    [rad * 0.58, 0.02, rad * 0.58]
  )
  disc.rotation.z = Math.PI / 2
  const hub = piece(
    g,
    'cylinder',
    0x1e293b,
    [0, 0, 0],
    [0.16, width * 1.3, 0.16]
  )
  hub.rotation.z = Math.PI / 2

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 8
    const spoke = piece(
      g,
      'box',
      0x94a3b8,
      [0, 0, 0],
      [0.02, (rad - width) * 1.9, 0.02]
    )
    spoke.rotation.x = a
  }
  return g
}

export function carVisual (parent, body = 0xf8fafc, bus = false) {
  const res = createV91Model(
    parent,
    {
      id: bus ? 'delivery' : 'suv',
      width: bus ? 2.55 : 2.35,
      length: bus ? 6.4 : 4.85,
      height: bus ? 2.78 : 1.78,
      color: body
    },
    false
  )
  return { g: res.root, steerPivots: res.frontSteerPivots, spinners: res.wheelSpinners }
}

export function bicycleVisual (parent, motor = false, color = 0x38bdf8) {
  const g = group(parent)
  const steerPivots = [],
    spinners = []

  if (motor) {
    const frameBlack = mat(0x1c2024, { roughness: 0.4, metalness: 0.5 })
    const tankWhite = mat(0xf1f5f9, { roughness: 0.2, metalness: 0.45 })
    const goldFork = mat(0xd4af37, { roughness: 0.25, metalness: 0.8 })
    const chrome = mat(0xdbe2ea, { roughness: 0.18, metalness: 0.9 })
    const tailLed = mat(0xff2626, { emissive: 0xff2222, emissiveIntensity: 0.95 })

    spinners.push(alloyWheel(g, [0, 0.56, 1.18], 0.56, 0.34, 6, 0x181b1e))
    const forkPivot = group(g, 0, 1.25, -0.78)
    forkPivot.rotation.x = 0.36
    for (const side of [-1, 1]) {
      piece(
        forkPivot,
        'cylinder',
        goldFork,
        [side * 0.19, -0.35, 0],
        [0.11, 0.95, 0.11],
        { cast: true }
      )
      piece(
        forkPivot,
        'cylinder',
        frameBlack,
        [side * 0.19, -0.05, 0],
        [0.14, 0.35, 0.14]
      )
    }
    piece(
      forkPivot,
      'cylinder',
      frameBlack,
      [0, -0.05, -0.14],
      [0.22, 0.26, 0.22],
      { rot: [Math.PI / 2, 0, 0] }
    )
    piece(
      forkPivot,
      'cylinder',
      frameBlack,
      [0, -0.28, -0.14],
      [0.22, 0.26, 0.22],
      { rot: [Math.PI / 2, 0, 0] }
    )
    const l1 = piece(
      forkPivot,
      'sphere',
      0xffffff,
      [0, -0.05, -0.26],
      [0.16, 0.16, 0.08]
    )
    const l2 = piece(
      forkPivot,
      'sphere',
      0xffffff,
      [0, -0.28, -0.26],
      [0.16, 0.16, 0.08]
    )
    l1.material = l2.material = mat(0xffffff, {
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.2
    })

    stick(forkPivot, [-0.52, 0.16, 0.08], [0.52, 0.16, 0.08], 0.055, frameBlack)
    spinners.push(alloyWheel(forkPivot, [0, -0.76, 0], 0.54, 0.26, 6, 0x181b1e))
    steerPivots.push(forkPivot)

    piece(g, 'sphere', tankWhite, [0, 1.32, -0.28], [0.76, 0.56, 1.25], {
      cast: true
    })
    piece(g, 'box', frameBlack, [0, 0.85, 0.05], [0.64, 0.68, 1.25], {
      cast: true
    })
    piece(g, 'sphere', 0x27272a, [0, 1.06, 0.58], [0.58, 0.34, 0.88], {
      cast: true
    })
    piece(g, 'sphere', tankWhite, [0, 1.15, 1.02], [0.56, 0.38, 0.65])
    piece(g, 'box', tailLed, [0, 1.18, 1.32], [0.3, 0.11, 0.08])
    for (const side of [-1, 1]) {
      stick(
        g,
        [side * 0.28, 0.82, -0.25],
        [side * 0.34, 0.52, 0.35],
        0.08,
        frameBlack
      )
      piece(
        g,
        'cylinder',
        chrome,
        [side * 0.34, 0.52, 0.78],
        [0.16, 1.05, 0.16],
        { rot: [Math.PI / 2, 0, 0] }
      )
      piece(
        g,
        'cylinder',
        0x181b20,
        [side * 0.34, 0.52, 1.32],
        [0.14, 0.08, 0.14],
        { rot: [Math.PI / 2, 0, 0] }
      )
    }
    return { g, steerPivots, spinners }
  }

  const frameMat = mat(color, { roughness: 0.22, metalness: 0.45 })
  const forkMat = mat(0x1e293b, { roughness: 0.38, metalness: 0.55 })
  const bikeTail = mat(0xff2626, { emissive: 0xef4444, emissiveIntensity: 0.85 })
  const bikeHead = mat(0xf8fafc, { emissive: 0xe0f2fe, emissiveIntensity: 1.0 })

  spinners.push(spokedBikeWheel(g, [0, 0.72, 1.08], 0.72, 0.11))
  stick(g, [0, 0.72, 1.08], [0, 1.36, 0.28], 0.045, frameMat)
  stick(g, [0, 0.72, 1.08], [0, 0.74, 0.14], 0.05, frameMat)
  stick(g, [0, 0.74, 0.14], [0, 1.44, 0.3], 0.065, frameMat)
  stick(g, [0, 0.74, 0.14], [0, 1.42, -0.66], 0.075, frameMat)
  stick(g, [0, 1.38, 0.28], [0, 1.5, -0.66], 0.065, frameMat)

  const crank = piece(
    g,
    'cylinder',
    0x334155,
    [0.09, 0.74, 0.14],
    [0.34, 0.04, 0.34],
    { rot: [0, 0, Math.PI / 2] }
  )
  spinners.push(crank)

  stick(g, [0, 1.44, 0.3], [0, 1.66, 0.34], 0.04, 0x334155)
  piece(g, 'box', 0x1e293b, [0, 1.7, 0.36], [0.24, 0.09, 0.52], {
    rot: [0.08, 0, 0]
  })

  const forkPivot = group(g, 0, 1.46, -0.66)
  forkPivot.rotation.x = 0.26
  for (const side of [-1, 1]) {
    stick(
      forkPivot,
      [side * 0.11, -0.05, 0],
      [side * 0.11, -0.78, 0],
      0.045,
      forkMat
    )
  }
  stick(forkPivot, [-0.46, 0.14, -0.04], [0.46, 0.14, -0.04], 0.042, 0x1e293b)
  piece(forkPivot, 'sphere', bikeHead, [0, 0.06, -0.11], [0.12, 0.12, 0.1])
  piece(g, 'box', bikeTail, [0, 1.38, 0.75], [0.12, 0.08, 0.08])
  piece(g, 'cylinder', 0x38bdf8, [0, 1.04, -0.18], [0.13, 0.3, 0.13], { rot: [0.65, 0, 0] })
  spinners.push(spokedBikeWheel(forkPivot, [0, -0.78, 0], 0.72, 0.11))
  steerPivots.push(forkPivot)

  return { g, steerPivots, spinners }
}

export function planeVisual (parent) {
  return buildV10AircraftModel('A5', parent)
}

export function planeVariant (parent, style) {
  const id = style === 'twin' ? 'A3' : style === 'jet' ? 'A2' : 'A4'
  return buildV10AircraftModel(id, parent)
}

export function helicopterVisual (parent) {
  return buildV10AircraftModel('H3', parent)
}

export class Vehicles {
  constructor (scene) {
    this.vehicles = [
      {
        kind: 'bicycle',
        name: 'Mountain Bike',
        icon: '🚲',
        x: 19,
        z: 26,
        yaw: Math.PI / 2,
        speed: 12,
        turn: 2.5,
        r: 1.2
      },
      {
        kind: 'motorbike',
        name: 'Cruiser Motorbike',
        icon: '🏍',
        x: -12,
        z: 14,
        yaw: 0,
        speed: 22,
        turn: 2.0,
        r: 1.45
      },
      {
        kind: 'car',
        name: 'Land Cruiser 300 SUV',
        icon: '🚙',
        x: -9,
        z: -41,
        yaw: Math.PI / 2,
        speed: 27,
        turn: 1.55,
        r: 2.7
      },
      {
        kind: 'car',
        name: 'Shan Yoma 4x4 SUV',
        icon: '🚙',
        x: 924,
        z: 290,
        groundY: 0,
        yaw: Math.PI / 2,
        speed: 27,
        turn: 1.55,
        r: 2.7
      },
      {
        kind: 'car',
        name: 'Highland Tea Shop Pickup',
        icon: '🚙',
        x: TEA_SHOP_ANCHOR.x + 7.4,
        z: TEA_SHOP_ANCHOR.z + 5.2,
        groundY: TEA_SHOP_ANCHOR.y,
        yaw: -Math.PI / 2,
        speed: 27,
        turn: 1.55,
        r: 2.7
      },
      {
        kind: 'car',
        name: 'Mandalay Hill 4x4 SUV',
        icon: '🚙',
        x: 182.8,
        z: -974,
        groundY: 0,
        yaw: 0,
        speed: 27,
        turn: 1.55,
        r: 2.7
      },
      {
        kind: 'car',
        name: 'Mandalay Hill Summit Sedan',
        icon: '🚙',
        x: 214,
        z: -1162,
        groundY: 46,
        yaw: Math.PI / 2,
        speed: 27,
        turn: 1.55,
        r: 2.7
      },
      {
        kind: 'bus',
        name: 'School Bus',
        icon: '🚌',
        x: 47,
        z: 12,
        yaw: 0,
        speed: 19,
        turn: 1.04,
        r: 4.8
      },
      ...MOORINGS.map(b => ({
        ...b,
        kind: 'boat',
        icon: '🚢',
        speed: b.variant === 'cargo' ? 12 : 17,
        turn: b.variant === 'fishing' ? 1.4 : 0.9
      })),
      {
        kind: 'plane',
        name: 'Orange-Gray Propeller Trainer',
        icon: '✈',
        x: 402,
        z: -322,
        yaw: Math.PI,
        speed: 42,
        turn: 0.73,
        r: 4,
        alt: 0
      },
      {
        kind: 'plane',
        name: 'Royal Mandalay Twin-Prop',
        icon: '✈',
        variant: 'twin',
        x: 363,
        z: -284,
        yaw: Math.PI,
        speed: 44,
        turn: 0.68,
        r: 5,
        alt: 0
      },
      {
        kind: 'plane',
        name: 'MAI Airbus A320 Airliner',
        icon: '✈',
        variant: 'jet',
        x: 364,
        z: -178,
        yaw: Math.PI,
        speed: 62,
        turn: 0.56,
        r: 5.5,
        alt: 0
      },
      {
        kind: 'plane',
        name: 'Heavy Cargo Jet',
        icon: '✈',
        variant: 'cargo',
        x: 364,
        z: -105,
        yaw: Math.PI,
        speed: 38,
        turn: 0.51,
        r: 6,
        alt: 0
      },
      {
        kind: 'helicopter',
        name: 'CH-47 Chinook Transport Helicopter',
        icon: '🚁',
        x: 368,
        z: -42,
        yaw: Math.PI,
        speed: 28,
        turn: 1.18,
        r: 3.1,
        alt: 0
      }
    ]

    for (const v of this.vehicles) {
      v.root = group(scene, v.x, v.groundY || 0, v.z)
      v.modelHolder = group(v.root)
      v.velocity = 0
      v.wheelSpinners = []
      v.frontSteerPivots = []
      v.turnAngle = 0
      v.pitchAngle = 0
      v.rollAngle = 0
      v.rotorSpeed = 6
      v.assetLoaded = true

      if (v.kind === 'bicycle' || v.kind === 'motorbike') {
        const res = bicycleVisual(
          v.modelHolder,
          v.kind === 'motorbike',
          v.kind === 'bicycle' ? 0x38bdf8 : 0x1e293b
        )
        v.frontSteerPivots = res.steerPivots
        v.wheelSpinners = res.spinners
      } else if (v.kind === 'car' || v.kind === 'bus') {
        const res = carVisual(
          v.modelHolder,
          v.kind === 'car' ? 0xf8fafc : 0xf6b918,
          v.kind === 'bus'
        )
        v.frontSteerPivots = res.steerPivots
        v.wheelSpinners = res.spinners
      } else if (v.kind === 'boat') {
        makeRiverBoat(v.modelHolder, v.variant)
      } else if (v.kind === 'plane' && !v.variant) {
        const res = createTrainerAircraft(v.modelHolder)
        v.prop = res.prop
        v.wheelSpinners = res.spinners
      } else if (v.kind === 'plane' && v.variant) {
        const res = v.variant === 'jet'
          ? createMAIAirbus(v.modelHolder)
          : planeVariant(v.modelHolder, v.variant)
        v.extraPropellers = res.propellers
        v.wheelSpinners = res.spinners
      } else if (v.kind === 'helicopter') {
        const res = createChinookAircraft(v.modelHolder)
        v.rotor = res.rotor
        v.tailRotor = res.tail ?? null
        v.secondaryRotor = res.secondaryRotor ?? null
        v.wheelSpinners = res.spinners
      }
      this.addHeadlights(v)
      this.positionVisual(v)
    }
  }

  addHeadlights (v) {
    const xSpread =
      v.kind === 'bus'
        ? 0.96
        : v.kind === 'car'
        ? 0.88
        : v.kind === 'plane'
        ? 2.4
        : v.kind === 'helicopter'
        ? 0.45
        : 0
    const dist =
      v.kind === 'bus'
        ? 4.65
        : v.kind === 'car'
        ? 2.48
        : v.kind === 'plane'
        ? 2.85
        : v.kind === 'helicopter'
        ? 3.55
        : v.kind === 'boat'
        ? 4.5
        : 1.05
    const y =
      v.kind === 'bus'
        ? 1.15
        : v.kind === 'car'
        ? 1.16
        : v.kind === 'plane'
        ? 1.32
        : v.kind === 'helicopter'
        ? 1.12
        : 1.22
    const material = new THREE.MeshStandardMaterial({
      color: 0xffefbd,
      emissive: 0xffeea7,
      emissiveIntensity: 0
    })
    v.lampMaterial = material
    v.lamps = group(v.modelHolder)
    if (!v.v10 && !v.modelType && v.kind !== 'car' && v.kind !== 'bus') {
      for (const x of xSpread ? [-xSpread, xSpread] : [0]) {
        piece(v.lamps, 'sphere', material, [x, y, -dist], [0.24, 0.16, 0.14])
      }
    }
    v.spot = new THREE.SpotLight(0xfff3cc, 0, 82, 0.36, 0.48, 1.4)
    v.spot.position.set(0, y + 0.18, -dist)
    v.spot.target.position.set(0, 0.1, -dist - 22)
    v.modelHolder.add(v.spot)
    v.modelHolder.add(v.spot.target)
  }

  setNightMode (strength, active) {
    for (const v of this.vehicles) {
      v.lampMaterial.emissiveIntensity = strength > 0.3 ? strength * 3.5 : 0
      v.spot.intensity = v === active && strength > 0.35 ? strength * 90 : 0
    }
  }

  positionVisual (v) {
    v.root.position.set(
      v.x,
      v.kind === 'plane' || v.kind === 'helicopter' ? v.alt : (v.groundY || 0),
      v.z
    )
    v.root.rotation.y = -v.yaw
  }

  setVisible (on) {
    for (const v of this.vehicles) v.root.visible = on
  }

  nearest (pos, max = 4.5) {
    let found = null,
      md = Infinity
    for (const v of this.vehicles) {
      const vy = v.kind === 'plane' || v.kind === 'helicopter' ? v.alt || 0 : (v.groundY || 0)
      if (Number.isFinite(pos.y) && Math.abs(vy - pos.y) > 3.5) continue
      const d = distance2(v, pos)
      const limit =
        v.kind === 'boat' && pos.x < RIVER.maxX + 16 ? Math.max(max, 25) : max
      if (d < limit && d < md) {
        md = d
        found = v
      }
    }
    return found
  }

  obstaclesExcept (active) {
    return this.vehicles
      .filter(
        v =>
          v !== active &&
          v.kind !== 'plane' &&
          v.kind !== 'boat' &&
          v.kind !== 'helicopter'
      )
      .map(v => vehicleBounds(v))
  }

  update (v, input, dt, world) {
    const move = (input.forward ? 1 : 0) - (input.back ? 1 : 0)
    const turning = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    v.yaw = turnYaw(v.yaw, turning, v.turn, dt)

    const CAR_MIN_SPEED = 30 / 3.6
    const CAR_MAX_SPEED = 120 / 3.6
    const isPlane = v.kind === 'plane'
    const isRoadMotor = v.kind === 'car' || v.kind === 'bus' || v.kind === 'motorbike'
    const landingApproach = isPlane && v.alt > 0.15 && input.fast && !input.jump

    if (isPlane) {
      v.__groundLaunch = Math.max(0, (v.__groundLaunch || 0) - dt)
      const target = planeTargetSpeedMph(v, input) * 0.44704
      const rate = landingApproach
        ? FLIGHT_RULES.planeLandingDecelMphPerSecond
        : input.back
          ? FLIGHT_RULES.planeBrakeMphPerSecond
          : v.alt <= 0.15 && !input.forward && !(v.__groundLaunch > 0)
            ? FLIGHT_RULES.planeGroundCoastMphPerSecond
            : null
      v.velocity = smoothPlaneVelocity(v.velocity, target, dt, rate)
      if (v.velocity < 0.07 && target === 0) v.velocity = 0
    } else if (isRoadMotor) {
      if (input.forward) {
        v.cruiseTimer = 0.55
        if (v.velocity < CAR_MIN_SPEED) {
          v.velocity = Math.min(CAR_MIN_SPEED, v.velocity + 24 * dt)
        } else {
          v.velocity = Math.min(
            CAR_MAX_SPEED,
            v.velocity + (input.fast ? 11.5 : 7.8) * dt
          )
        }
      } else if (input.back) {
        v.cruiseTimer = 0
        if (v.velocity > 0.25) {
          v.velocity = Math.max(0, v.velocity - 18 * dt)
        } else {
          v.velocity = Math.max(-CAR_MIN_SPEED, v.velocity - 7.5 * dt)
        }
      } else if ((v.cruiseTimer || 0) > 0) {
        v.cruiseTimer = Math.max(0, v.cruiseTimer - dt)
        if (v.velocity < CAR_MIN_SPEED) {
          v.velocity = Math.min(CAR_MIN_SPEED, v.velocity + 22 * dt)
        }
      } else {
        const decel = 3.5 * dt
        v.velocity =
          Math.abs(v.velocity) <= decel
            ? 0
            : v.velocity - Math.sign(v.velocity) * decel
      }
      if (Math.abs(v.velocity) > 0.4 && Math.abs(v.pitchAngle || 0) > 0.025) {
        v.velocity = clamp(
          v.velocity - Math.sin(v.pitchAngle || 0) * 1.6 * dt,
          -CAR_MIN_SPEED,
          CAR_MAX_SPEED
        )
      }
    } else {
      const max = v.speed * (input.fast ? 1.2 : 1)
      const target = move >= 0 ? move * max : move * max * 0.5
      v.velocity += (target - v.velocity) * Math.min(1, dt * 4)
      if (Math.abs(v.velocity) < 0.07) v.velocity = 0
    }

    let climbInput = 0
    let floor = 0
    if (v.kind === 'plane' || v.kind === 'helicopter') {
      const pad = v.kind === 'helicopter' ? world.landingPadAt(v.x, v.z) : null
      const padSurfaceY = pad ? pad.y + 0.34 : 0
      const roofFloorY = v.kind === 'helicopter' ? world.getRoofCeilingAt(v.x, v.z, v.r) : 0
      floor = v.kind === 'helicopter'
        ? Math.max(
            pad && v.alt >= padSurfaceY - 1.5 ? padSurfaceY : 0,
            v.alt >= roofFloorY - 1.0 ? roofFloorY : 0
          )
        : 0

      climbInput = (input.jump ? 1 : 0) - (input.fast ? 1 : 0)
      if (v.kind === 'plane' && climbInput > 0 &&
          v.alt <= floor + 0.2 &&
          Math.abs(v.velocity) + 1e-6 < FLIGHT_RULES.takeoffSpeed) {
        climbInput = 0
      }
      let climbRate = v.kind === 'helicopter' ? 14 : 24
      if (climbInput < 0 && v.alt - floor < 9) {
        climbRate *= clamp((v.alt - floor) / 9, 0.18, 1)
      }
      v.verticalVel = THREE.MathUtils.lerp(
        v.verticalVel || 0,
        climbInput * climbRate,
        Math.min(1, dt * 6.5)
      )
      let nextAltitude = clamp(
        v.alt + v.verticalVel * dt,
        floor,
        FLIGHT_RULES.maxAltitude
      )
      if (nextAltitude <= floor + 0.02) {
        nextAltitude = floor
        v.verticalVel = 0
      }
      if (v.kind === 'plane') {
        nextAltitude = advancePlaneTouchdown(v, nextAltitude, floor, climbInput, dt)
      }
      v.alt = nextAltitude
      if (v.kind === 'plane') {
        v.flightPhase = v.touchdownStage === 'FLARE' ? 'FLARE'
          : v.touchdownStage === 'ROLLOUT' ? 'ROLLOUT'
          : v.alt <= floor + 0.25 ? 'GROUND'
          : landingApproach ? 'LANDING'
          : v.velocity < FLIGHT_RULES.planeMinAirborneMph * 0.44704 - 0.01
            ? 'TAKEOFF' : 'FLIGHT'
      }
      v.onPad =
        v.kind === 'helicopter' && pad && Math.abs(v.alt - padSurfaceY) < 0.22
          ? { ...pad, y: padSurfaceY }
          : null
    }

    if (v.kind === 'helicopter' &&
        (v.alt <= floor + FLIGHT_RULES.heliHorizontalClearance || v.onPad)) {
      v.velocity = 0
    }
    if (v.kind === 'plane') syncLandingGear(v)

    const direction = forward(v.yaw),
      dx = direction.x * v.velocity * dt,
      dz = direction.z * v.velocity * dt
    if (v.kind === 'boat') {
      const nx = clamp(v.x + dx, RIVER.minX + 9, RIVER.maxX - 9),
        nz = clamp(v.z + dz, -MAP_HALF + 18, MAP_HALF - 18)
      const otherBoat = this.vehicles.find(
        other =>
          other !== v &&
          other.kind === 'boat' &&
          Math.hypot(nx - other.x, nz - other.z) < v.r + other.r + 1
      )
      if (!otherBoat) {
        v.x = nx
        v.z = nz
      } else v.velocity = 0
      v.modelHolder.position.y =
        Math.sin(performance.now() * 0.0025 + v.x) * 0.08
      v.modelHolder.rotation.z = THREE.MathUtils.lerp(
        v.modelHolder.rotation.z,
        -turning * 0.06,
        Math.min(1, dt * 4)
      )
    } else if (v.kind === 'plane' || v.kind === 'helicopter') {
      const heightObstacles = world.getAircraftCollisionBoxes(v.alt)
      const hitR = v.kind === 'plane' ? Math.min(v.r || 4, 4.2) : v.r
      const result = sweptMove(v, dx, dz, hitR, heightObstacles)
      v.x = result.x
      v.z = result.z
      if (result.blocked) v.velocity *= 0.65

      if (v.alt <= 0.2) {
        const body = vehicleBounds({ ...v, x: v.x, z: v.z }, 0)
        const water =
          world.waterBlocked(body.minX, body.minZ) ||
          world.waterBlocked(body.maxX, body.minZ) ||
          world.waterBlocked(body.minX, body.maxZ) ||
          world.waterBlocked(body.maxX, body.maxZ)
        if (water) v.velocity = 0
      }
    } else {
      const obstacles = world
        .getCollisionBoxes(false)
        .concat(this.obstaclesExcept(v))
      const result = sweptMove(v, dx, dz, v.r, obstacles)
      let nx = result.x
      let nz = result.z
      if (typeof world.enforceMountainGuardrails === 'function') {
        const rail = world.enforceMountainGuardrails(
          nx,
          nz,
          v.x,
          v.z,
          v.r,
          v.groundY || 0
        )
        nx = rail.x
        nz = rail.z
        if (rail.blocked) {
          v.velocity *= 0.88
        }
      }
      const refY = v.groundY || 0
      const nextGroundY =
        typeof world.groundHeightAt === 'function'
          ? world.groundHeightAt(nx, nz, refY)
          : 0
      const body = vehicleBounds({ ...v, x: nx, z: nz }, 0)
      const water =
        nextGroundY <= 1.2 &&
        (world.waterBlocked(body.minX, body.minZ) ||
          world.waterBlocked(body.maxX, body.minZ) ||
          world.waterBlocked(body.minX, body.maxZ) ||
          world.waterBlocked(body.maxX, body.maxZ))
      if (water) v.velocity = 0
      else {
        v.x = nx
        v.z = nz
        const trackRate = Math.abs(nextGroundY - refY) > 1.2 ? 18 : 28
        v.groundY = THREE.MathUtils.lerp(refY, nextGroundY, Math.min(1, dt * trackRate))
        if (result.blocked) v.velocity = 0
      }

      if (typeof world.groundHeightAt === 'function') {
        const rightVec = { x: Math.cos(v.yaw), z: Math.sin(v.yaw) }
        const halfWheelbase = v.kind === 'bus' ? 2.4 : v.kind === 'car' ? 1.8 : 1.0
        const halfTrack = v.kind === 'bus' ? 1.0 : v.kind === 'car' ? 0.9 : 0.35
        const sampleY = v.groundY || 0
        const frontY = world.groundHeightAt(
          v.x + direction.x * halfWheelbase,
          v.z + direction.z * halfWheelbase,
          sampleY
        )
        const rearY = world.groundHeightAt(
          v.x - direction.x * halfWheelbase,
          v.z - direction.z * halfWheelbase,
          sampleY
        )
        const leftY = world.groundHeightAt(
          v.x - rightVec.x * halfTrack,
          v.z - rightVec.z * halfTrack,
          sampleY
        )
        const rightY = world.groundHeightAt(
          v.x + rightVec.x * halfTrack,
          v.z + rightVec.z * halfTrack,
          sampleY
        )
        const wheelAvgY = (frontY + rearY + leftY + rightY) * 0.25
        if (Math.abs(wheelAvgY - sampleY) < 1.2) {
          v.groundY = THREE.MathUtils.lerp(sampleY, wheelAvgY, Math.min(1, dt * 16))
        }
        const targetSlope = clamp(
          Math.atan2(frontY - rearY, halfWheelbase * 2),
          -0.36,
          0.36
        )
        v.pitchAngle = THREE.MathUtils.lerp(
          v.pitchAngle || 0,
          targetSlope,
          Math.min(1, dt * 12)
        )
        v.modelHolder.rotation.x = v.pitchAngle

        if (v.kind === 'car' || v.kind === 'bus') {
          const targetRoll = clamp(
            Math.atan2(rightY - leftY, halfTrack * 2),
            -0.24,
            0.24
          )
          v.rollAngle = THREE.MathUtils.lerp(
            v.rollAngle || 0,
            targetRoll,
            Math.min(1, dt * 10)
          )
          v.modelHolder.rotation.z = v.rollAngle
        }
      }
    }

    if (v.kind === 'plane') {
      const flare = v.touchdownStage === 'FLARE' ||
        (climbInput < 0 && v.alt > floor + 0.15 && v.alt < floor + 5)
      const climbPitch = v.alt > 0.2
        ? clamp((v.verticalVel || 0) * 0.011, -0.18, 0.22)
        : 0
      const targetPitch = v.touchdownStage === 'FLARE'
        ? (v.touchdownPitch || 0.1)
        : flare
          ? FLIGHT_RULES.touchdownNoseUpRadians
          : climbPitch
      const targetRoll = v.alt > 0.5 ? -turning * 0.34 : 0
      v.pitchAngle = THREE.MathUtils.lerp(
        v.pitchAngle,
        targetPitch,
        Math.min(1, dt * 5.5)
      )
      v.rollAngle = THREE.MathUtils.lerp(
        v.rollAngle,
        targetRoll,
        Math.min(1, dt * 5.5)
      )
      v.modelHolder.rotation.x = v.pitchAngle
      v.modelHolder.rotation.z =
        v.rollAngle +
        Math.sin(performance.now() * 0.003) *
          Math.min(0.025, Math.abs(v.velocity) / 900)
    } else if (v.kind === 'helicopter') {
      const airborne = v.alt > floor + 0.15 && !v.onPad
      const targetPitch = airborne ? -(v.velocity / v.speed) * 0.16 : 0
      const targetRoll = airborne ? -turning * 0.2 : 0
      v.pitchAngle = THREE.MathUtils.lerp(
        v.pitchAngle,
        targetPitch,
        Math.min(1, dt * 5)
      )
      v.rollAngle = THREE.MathUtils.lerp(
        v.rollAngle,
        targetRoll,
        Math.min(1, dt * 5)
      )
      v.modelHolder.rotation.x = v.pitchAngle
      v.modelHolder.rotation.z = v.rollAngle
    } else if (v.kind === 'bicycle' || v.kind === 'motorbike') {
      const lean = -turning * Math.min(1, Math.abs(v.velocity) / 10) * 0.24
      v.rollAngle = THREE.MathUtils.lerp(v.rollAngle, lean, Math.min(1, dt * 8))
      v.modelHolder.rotation.z = v.rollAngle
    }

    const propSpin =
      dt * (12 + Math.abs(v.velocity) * 0.65 + (v.alt > 0.2 ? 16 : 0))
    if (v.prop) v.prop.rotation.z += propSpin
    if (v.extraPropellers)
      for (const p of v.extraPropellers) p.rotation.z += propSpin * 1.1
    if (v.rotor) {
      const targetRotor =
        v.alt > floor + 0.08 || Math.abs(v.velocity) > 0.2 || input.jump
          ? 28
          : 10
      v.rotorSpeed = THREE.MathUtils.lerp(
        v.rotorSpeed,
        targetRotor,
        Math.min(1, dt * 3)
      )
      v.rotor.rotation.y += dt * v.rotorSpeed
      if (v.secondaryRotor) v.secondaryRotor.rotation.y -= dt * v.rotorSpeed
    }
    if (v.tailRotor) v.tailRotor.rotation.x += dt * (v.rotorSpeed * 1.35)

    const wheelRadius = v.kind === 'bus' ? 0.65 : v.kind === 'car' ? 0.56 : 0.7
    if (v.wheelSpinners) {
      for (const spinner of v.wheelSpinners)
        spinner.rotation.x -= (v.velocity * dt) / wheelRadius
    }
    v.turnAngle = THREE.MathUtils.lerp(
      v.turnAngle || 0,
      -turning * (v.kind === 'bus' ? 0.32 : 0.52),
      Math.min(1, dt * 8)
    )
    if (v.frontSteerPivots) {
      for (const pivot of v.frontSteerPivots) pivot.rotation.y = v.turnAngle
    }

    this.positionVisual(v)
    return Math.hypot(dx, dz)
  }
}
