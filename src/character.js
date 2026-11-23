import * as THREE from 'three'
import { decorateMandalayHero } from './v104-character-visuals.js' // ML_V104_CHARACTER_VISUALS

// V7 articulated character system
const AVATARS = [
  {
    id: 'shirt_male',
    label: 'Mandalay Streetwear — Male',
    shirt: 0x292d37,
    pants: 0x373a42,
    skin: 0xd6a080,
    hair: 0x171922,
    shoes: 0xf2f2f3
  },
  {
    id: 'blazer_female',
    label: 'Mandalay Streetwear — Female',
    shirt: 0xd4c8d4,
    pants: 0x45404b,
    skin: 0xe1af90,
    hair: 0x252029,
    shoes: 0xf4f1ec
  },
  {
    id: 'jacket_senior',
    label: 'Olive Field Jacket',
    shirt: 0x63785c,
    pants: 0x434b4f,
    skin: 0xc89169,
    hair: 0x858e90,
    shoes: 0x343433
  },
  {
    id: 'rainbow_female',
    label: 'Saffron & Teal Outfit',
    shirt: 0xe5b237,
    pants: 0x167971,
    skin: 0xd8a47d,
    hair: 0x262020,
    shoes: 0xf0eee6
  },
  {
    id: 'sport_male',
    label: 'Cobalt Sport Kit',
    shirt: 0x3274d8,
    pants: 0x243e53,
    skin: 0xd29a76,
    hair: 0x20252b,
    shoes: 0xb84245
  },
  {
    id: 'olive_female',
    label: 'Emerald Tunic',
    shirt: 0x27866f,
    pants: 0x434653,
    skin: 0xe0ad89,
    hair: 0x35261f,
    shoes: 0x754c30
  }
]

const UP = new THREE.Vector3(0, 1, 0)
const V = (x, y, z) => new THREE.Vector3(x, y, z)

function material (color, metalness = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness
  })
}

function mesh (parent, geometry, mat, pos, scale) {
  const m = new THREE.Mesh(geometry, mat)
  m.position.set(...pos)
  if (scale) m.scale.set(...scale)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function ellipsoid (parent, mat, p, s) {
  return mesh(parent, new THREE.SphereGeometry(1, 14, 10), mat, p, s)
}

function joint (parent, mat, radius = 0.11) {
  return ellipsoid(parent, mat, [0, 0, 0], [radius, radius, radius])
}

function section (parent, mat, radiusTop, radiusBottom) {
  return mesh(
    parent,
    new THREE.CylinderGeometry(radiusTop, radiusBottom, 1, 10),
    mat,
    [0, 0, 0]
  )
}

function setSection (obj, a, b) {
  const delta = b.clone().sub(a)

  obj.position.copy(a).add(b).multiplyScalar(0.5)
  obj.quaternion.setFromUnitVectors(UP, delta.clone().normalize())
  obj.scale.set(1, delta.length(), 1)
}

function createLimb (
  parent,
  mainMat,
  endMat,
  upperSize,
  lowerSize,
  isLeg = false
) {
  const upper = section(parent, mainMat, upperSize, upperSize * 0.88)

  const lower = section(parent, mainMat, lowerSize, lowerSize * 0.85)

  const middle = joint(parent, mainMat, lowerSize * 1.1)

  const end = isLeg
    ? mesh(parent, new THREE.BoxGeometry(0.19, 0.12, 0.34), endMat, [0, 0, 0])
    : ellipsoid(parent, endMat, [0, 0, 0], [0.095, 0.13, 0.075])

  return {
    upper,
    lower,
    middle,
    end,
    a: V(0, 0, 0),
    b: V(0, 0, 0),
    c: V(0, 0, 0),
    initialized: false,
    isLeg
  }
}

function solve2BoneIK (a, c, len1, len2, bendHint) {
  const delta = c.clone().sub(a)
  let rawD = delta.length()
  const dir = rawD > 1e-5 ? delta.divideScalar(rawD) : V(0, -1, 0)
  const minD = Math.abs(len1 - len2) + 0.02
  const maxD = len1 + len2 - 0.008
  const d = THREE.MathUtils.clamp(rawD, minD, maxD)
  const cClamped = a.clone().addScaledVector(dir, d)

  const x = THREE.MathUtils.clamp((len1 * len1 - len2 * len2 + d * d) / (2 * d), 0, len1)
  const y = Math.sqrt(Math.max(0, len1 * len1 - x * x))

  const bend = bendHint.clone().addScaledVector(dir, -bendHint.dot(dir))
  if (bend.lengthSq() < 1e-6) {
    const fallback = Math.abs(dir.y) < 0.9 ? V(0, 1, 0) : V(0, 0, -1)
    bend.copy(fallback).addScaledVector(dir, -fallback.dot(dir))
  }
  bend.normalize()

  const b = a.clone().addScaledVector(dir, x).addScaledVector(bend, y)
  return { b, c: cClamped }
}

function moveLimb (limb, a, b, c, dt = 1, footPitch = 0) {
  const t = limb.initialized ? Math.min(1, dt * 18) : 1

  limb.a.lerp(a, t)
  limb.b.lerp(b, t)
  limb.c.lerp(c, t)
  limb.initialized = true

  setSection(limb.upper, limb.a, limb.b)
  setSection(limb.lower, limb.b, limb.c)

  limb.middle.position.copy(limb.b)
  limb.end.position.copy(limb.c)

  if (limb.isLeg) {
    limb.end.position.z -= 0.1
    limb.end.rotation.x = THREE.MathUtils.lerp(limb.end.rotation.x, footPitch, t)
  }
}

export function buildHumanAvatar (parent, preset) {
  const root = new THREE.Group()
  parent.add(root)

  const skin = material(preset.skin)
  const shirt = material(preset.shirt)
  const pants = material(preset.pants)
  const hair = material(preset.hair)
  const shoes = material(preset.shoes)
  const dark = material(0x303439)
  const white = material(0xf4f1e9)

  // Pelvis
  const pelvis = ellipsoid(root, pants, [0, 1.02, 0], [0.31, 0.22, 0.22])

  // Connected torso that leans from the hips
  const torso = new THREE.Group()
  torso.position.y = 1.02
  root.add(torso)

  mesh(
    torso,
    new THREE.CylinderGeometry(0.31, 0.24, 0.68, 12),
    shirt,
    [0, 0.37, 0],
    [1.1, 1, 0.85]
  )

  ellipsoid(torso, shirt, [0, 0.61, 0], [0.37, 0.2, 0.25])

  mesh(
    torso,
    new THREE.CylinderGeometry(0.11, 0.13, 0.2, 10),
    skin,
    [0, 0.78, 0]
  )

  for (const side of [-1, 1]) {
    ellipsoid(torso, shirt, [side * 0.31, 0.63, 0], [0.12, 0.13, 0.15])
  }

  // Face and hair
  const head = new THREE.Group()
  head.position.set(0, 0.96, -0.015)
  torso.add(head)

  ellipsoid(head, skin, [0, 0, 0], [0.245, 0.302, 0.25])

  ellipsoid(head, hair, [0, 0.18, 0.028], [0.254, 0.16, 0.25])

  for (const side of [-1, 1]) {
    ellipsoid(head, skin, [side * 0.24, 0.005, 0], [0.04, 0.072, 0.058])

    ellipsoid(head, white, [side * 0.086, 0.02, -0.226], [0.052, 0.035, 0.014])

    ellipsoid(head, dark, [side * 0.086, 0.017, -0.241], [0.021, 0.024, 0.012])

    mesh(head, new THREE.BoxGeometry(0.095, 0.016, 0.017), hair, [
      side * 0.087,
      0.1,
      -0.234
    ])
  }

  ellipsoid(head, skin, [0, -0.072, -0.245], [0.052, 0.085, 0.043])

  mesh(head, new THREE.BoxGeometry(0.1, 0.016, 0.015), dark, [0, -0.16, -0.23])

  const arms = [
    createLimb(root, shirt, skin, 0.12, 0.095),
    createLimb(root, shirt, skin, 0.12, 0.095)
  ]

  const legs = [
    createLimb(root, pants, shoes, 0.16, 0.125, true),
    createLimb(root, pants, shoes, 0.16, 0.125, true)
  ]

  const rig = {
    pelvis,
    torso,
    head,
    arms,
    legs,
    root
  }

  poseRig(rig, 'standing', 0, 0, 1)

  // V10.4: Keep the same limb rig and animation functions.
  if (preset.id === 'shirt_male' || preset.id === 'blazer_female') {
    decorateMandalayHero(
      rig,
      preset,
      preset.id === 'blazer_female' ? 'female' : 'male'
    )
  }

  return { root, rig }
}

function poseRig (rig, mode, phase, speed, dt, opts = {}) {
  const bike = mode === 'bicycle'
  const motor = mode === 'motorbike'
  const riding = bike || motor
  const blend = Math.min(1, dt * 11)

  if (riding) {
    const pedal = bike ? Math.sin(phase) * 0.15 : 0
    const targetLean = motor ? -0.24 : -0.37

    if (rig.pelvis) rig.pelvis.position.y = 1.02
    rig.torso.position.y = 1.02
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, targetLean, blend)
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, 0, blend)
    rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, blend)
    rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.1, blend)
    rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, blend)

    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1
      const shoulderY = 1.02 + 0.63 * Math.cos(rig.torso.rotation.x)
      const shoulderZ = 0.63 * Math.sin(rig.torso.rotation.x)
      const shoulder = V(side * 0.34, shoulderY, shoulderZ)
      const elbow = motor
        ? V(side * 0.43, 1.32, -0.62)
        : V(side * 0.41, 1.31, -0.64)
      const wrist = motor
        ? V(side * 0.52, 1.1, -1.18)
        : V(side * 0.45, 1.0, -1.01)
      moveLimb(rig.arms[i], shoulder, elbow, wrist, dt)

      const hip = V(side * 0.18, 1.01, 0)
      const knee = motor
        ? V(side * 0.26, 0.57, -0.27)
        : V(side * 0.21, 0.55 + side * pedal, -0.36)
      const ankle = motor
        ? V(side * 0.32, 0.24, -0.22)
        : V(side * 0.22, 0.16 + side * pedal, -0.21)
      moveLimb(rig.legs[i], hip, knee, ankle, dt, 0)
    }
    return
  }

  const moveAmt = THREE.MathUtils.clamp(speed, 0, 1)
  const walkWeight = THREE.MathUtils.clamp(moveAmt / 0.56, 0, 1)
  const runWeight = THREE.MathUtils.clamp((moveAmt - 0.56) / 0.44, 0, 1)
  const grounded = opts.grounded !== false
  const vy = opts.vy || 0
  const turnRate = opts.turnRate || 0
  const landAmount = THREE.MathUtils.clamp(opts.landAmount || 0, 0, 1)
  const time = opts.time || 0
  const breath = Math.sin(time * 2.1) * 0.014 * (1 - moveAmt)

  const targetLean = grounded
    ? -0.07 * walkWeight - 0.19 * runWeight - 0.16 * landAmount - breath
    : -0.12
  const targetTwist = grounded
    ? Math.sin(phase) * (0.09 * walkWeight + 0.13 * runWeight)
    : 0
  const targetBank =
    THREE.MathUtils.clamp(turnRate * 0.032 * moveAmt, -0.17, 0.17) +
    (grounded ? Math.cos(phase) * 0.025 * moveAmt : 0)

  const pelvisDip = grounded
    ? -0.045 * runWeight - 0.10 * landAmount + breath * 0.4
    : -0.04

  if (rig.pelvis) {
    rig.pelvis.position.y = THREE.MathUtils.lerp(rig.pelvis.position.y, 1.02 + pelvisDip, blend)
  }
  rig.torso.position.y = THREE.MathUtils.lerp(rig.torso.position.y, 1.02 + pelvisDip, blend)
  rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, targetLean, blend)
  rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, targetTwist, blend)
  rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, targetBank, blend)

  rig.head.rotation.x = THREE.MathUtils.lerp(
    rig.head.rotation.x,
    -rig.torso.rotation.x * 0.65,
    blend
  )
  rig.head.rotation.y = THREE.MathUtils.lerp(
    rig.head.rotation.y,
    -rig.torso.rotation.y * 0.72,
    blend
  )

  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1
    const shoulderOffset = V(side * 0.34, 0.63 + breath * 0.5, 0)
    shoulderOffset.applyEuler(rig.torso.rotation)
    const shoulder = shoulderOffset.add(rig.torso.position)

    let wristTarget
    if (!grounded) {
      const airLift = THREE.MathUtils.clamp(vy * 0.025, -0.12, 0.16)
      wristTarget = V(side * 0.48, 1.28 + airLift, i === 0 ? -0.28 : -0.18)
    } else {
      const armPhase = phase + i * Math.PI
      const armSwing = -Math.sin(armPhase)
      const armForward = Math.max(0, -armSwing)
      const armBack = Math.max(0, armSwing)
      const idleCurl = (1 - moveAmt) * -0.06
      const armReachZ =
        armSwing * (0.28 * walkWeight + 0.22 * runWeight) - 0.18 * runWeight + idleCurl
      const armLiftY =
        1.04 +
        breath * 0.6 +
        0.22 * runWeight +
        armForward * (0.06 * walkWeight + 0.14 * runWeight) +
        armBack * 0.08 * runWeight
      const armX = side * (0.39 - 0.06 * runWeight - armForward * 0.05 * runWeight)
      wristTarget = V(armX, armLiftY, armReachZ)
    }

    const armIK = solve2BoneIK(
      shoulder,
      wristTarget,
      0.34,
      0.32,
      V(side * 0.22, -0.32, 1.0)
    )
    moveLimb(rig.arms[i], shoulder, armIK.b, armIK.c, dt)

    const hip = V(side * 0.175, 1.01 + pelvisDip, 0)
    let ankleTarget
    let footPitch = 0

    if (!grounded) {
      if (vy > 1.2) {
        ankleTarget = i === 0
          ? V(side * 0.18, 0.38, -0.22)
          : V(side * 0.18, 0.24, 0.28)
        footPitch = i === 0 ? -0.18 : -0.32
      } else {
        ankleTarget = V(side * 0.18, 0.14, i === 0 ? -0.10 : 0.12)
        footPitch = -0.12
      }
    } else {
      const legPhase = phase + i * Math.PI
      const stride = Math.sin(legPhase)
      const lift = Math.max(0, Math.cos(legPhase))
      const strideLen = 0.35 * walkWeight + 0.25 * runWeight
      const footLift = lift * (0.14 * walkWeight + 0.27 * runWeight)
      ankleTarget = V(side * 0.17, 0.08 + footLift, -stride * strideLen)
      footPitch = (stride * 0.24 - lift * 0.16) * moveAmt
    }

    const legIK = solve2BoneIK(hip, ankleTarget, 0.47, 0.46, V(0, 0, -1))
    moveLimb(rig.legs[i], hip, legIK.b, legIK.c, dt, footPitch)
  }
}

export class Character {
  constructor (scene) {
    this.root = new THREE.Group()
    scene.add(this.root)

    this.model = new THREE.Group()
    this.root.add(this.model)

    this.phase = 0
    this.smoothSpeed = 0
    this.avatarIndex = 0
    this.loaded = false
    this.rig = null

    this.loadAvatar(0)
  }

  loadAvatar (index) {
    const geometries = new Set()
    const materials = new Set()

    this.model.traverse(obj => {
      if (obj.isMesh) {
        geometries.add(obj.geometry)

        if (Array.isArray(obj.material)) {
          obj.material.forEach(m => materials.add(m))
        } else {
          materials.add(obj.material)
        }
      }
    })

    this.model.clear()

    geometries.forEach(g => g.dispose())
    materials.forEach(m => m.dispose())

    this.avatarIndex =
      ((index % AVATARS.length) + AVATARS.length) % AVATARS.length

    this.rig = buildHumanAvatar(this.model, AVATARS[this.avatarIndex]).rig

    this.loaded = true
  }

  setPosition (x, y, z, yaw) {
    this.root.position.set(x, y, z)
    this.root.rotation.y = -yaw
  }

  setVisible (value) {
    this.root.visible = value
  }

  changeOutfit () {
    this.loadAvatar(this.avatarIndex + 1)
    return this.avatarName
  }

  get avatarName () {
    return AVATARS[this.avatarIndex].label
  }

  animateRiding (dt, kind, speed) {
    if (!this.loaded) return

    this.phase += dt * Math.max(1, speed * (kind === 'bicycle' ? 0.8 : 0.2))

    poseRig(this.rig, kind, this.phase, 0, dt)

    this.model.position.y = THREE.MathUtils.lerp(
      this.model.position.y,
      kind === 'motorbike' ? 0.24 : 0,
      Math.min(1, dt * 10)
    )
    this.model.rotation.z = THREE.MathUtils.lerp(
      this.model.rotation.z,
      0,
      Math.min(1, dt * 12)
    )
  }

  resetRiding () {
    this.model.position.y = 0
    this.model.rotation.z = 0
    this.smoothSpeed = 0

    if (this.rig) {
      poseRig(this.rig, 'standing', this.phase, 0, 1)
    }
  }

  animate (dt, speedRatio, grounded, time, opts = {}) {
    if (!this.loaded) return

    const targetSpeed = THREE.MathUtils.clamp(speedRatio, 0, 1)
    this.smoothSpeed = THREE.MathUtils.lerp(
      this.smoothSpeed,
      targetSpeed,
      Math.min(1, dt * 11)
    )

    const walkWeight = THREE.MathUtils.clamp(this.smoothSpeed / 0.56, 0, 1)
    const runWeight = THREE.MathUtils.clamp((this.smoothSpeed - 0.56) / 0.44, 0, 1)

    if (this.smoothSpeed > 0.02 && grounded) {
      const freq = 5.2 + walkWeight * 3.1 + runWeight * 4.5
      this.phase += dt * freq
    }

    poseRig(this.rig, 'standing', this.phase, this.smoothSpeed, dt, {
      grounded,
      time,
      vy: opts.vy || 0,
      turnRate: opts.turnRate || 0,
      landAmount: opts.landAmount || 0
    })

    const bounce = grounded
      ? Math.max(
          0,
          Math.abs(Math.sin(this.phase)) * 0.045 * runWeight +
            Math.abs(Math.cos(this.phase)) * 0.018 * walkWeight
        )
      : 0

    this.model.position.y = bounce
    const targetRoll = THREE.MathUtils.clamp(
      (opts.turnRate || 0) * 0.022 * this.smoothSpeed,
      -0.1,
      0.1
    )
    this.model.rotation.z = THREE.MathUtils.lerp(
      this.model.rotation.z,
      targetRoll,
      Math.min(1, dt * 12)
    )
  }
}

export { AVATARS }
