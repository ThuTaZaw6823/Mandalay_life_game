/** Mandalay Life V10 / V11.6 — 10 Studio-Detail Aircraft & Extended Airport Parking.
 *  Replaces the low-detail GLB blobs with procedural studio 3D aircraft matching the reference fleet.
 *  Keeps Vehicles.update controller (E / WASD / SPACE / SHIFT) and syncLandingGear rules intact.
 */
import * as THREE from 'three'
import { buildV10AircraftModel } from './aircraft-models.js'

// Runway center: (402, -198), 760 game units long, separated from parking.
// The five west bays are for fixed-wing aircraft; five east pads for rotorcraft.
export const AIRCRAFT_V10 = Object.freeze([
  {
    id: 'A1',
    file: '01_mandalay_skyline_airliner.glb',
    name: 'Mandalay Skyline Airliner',
    kind: 'plane',
    x: 319,
    z: -520,
    scale: 1.0,
    r: 11.8,
    speed: 58,
    turn: 0.62,
    length: 28,
    width: 26
  },
  {
    id: 'A2',
    file: '02_executive_business_jet.glb',
    name: 'Mandalay Executive Business Jet',
    kind: 'plane',
    x: 319,
    z: -380,
    scale: 1.0,
    r: 8.8,
    speed: 65,
    turn: 0.75,
    length: 22,
    width: 19
  },
  {
    id: 'A3',
    file: '03_regional_turboprop.glb',
    name: 'Mandalay Regional Turboprop',
    kind: 'plane',
    x: 319,
    z: -246,
    scale: 1.0,
    r: 11.5,
    speed: 46,
    turn: 0.7,
    length: 22,
    width: 23
  },
  {
    id: 'A4',
    file: '04_heavy_cargo.glb',
    name: 'Irrawaddy Heavy Cargo',
    kind: 'plane',
    x: 319,
    z: -108,
    scale: 1.0,
    r: 15.9,
    speed: 43,
    turn: 0.52,
    length: 31,
    width: 33
  },
  {
    id: 'A5',
    file: '05_light_trainer.glb',
    name: 'Mandalay Light Trainer',
    kind: 'plane',
    x: 319,
    z: 117,
    scale: 1.0,
    r: 4.9,
    speed: 35,
    turn: 1.0,
    length: 12.6,
    width: 14
  },
  {
    id: 'H1',
    file: '06_electric_evtol.glb',
    name: 'Mandalay Electric eVTOL',
    kind: 'helicopter',
    x: 493,
    z: -530,
    scale: 1.0,
    r: 6.7,
    speed: 28,
    turn: 1.55,
    length: 11,
    width: 12
  },
  {
    id: 'H2',
    file: '07_mandalay_rescue.glb',
    name: 'Mandalay Rescue Helicopter',
    kind: 'helicopter',
    x: 493,
    z: -421,
    scale: 1.0,
    r: 6.5,
    speed: 31,
    turn: 1.3,
    length: 14,
    width: 12
  },
  {
    id: 'H3',
    file: '08_city_patrol_police.glb',
    name: 'Mandalay Police Helicopter',
    kind: 'helicopter',
    x: 493,
    z: -323,
    scale: 1.0,
    r: 6.5,
    speed: 32,
    turn: 1.36,
    length: 14,
    width: 12
  },
  {
    id: 'H4',
    file: '09_utility_transport.glb',
    name: 'Royal Utility Transport Helicopter',
    kind: 'helicopter',
    x: 493,
    z: 35,
    scale: 1.0,
    r: 9.5,
    speed: 30,
    turn: 1.03,
    length: 19,
    width: 15
  },
  {
    id: 'H5',
    file: '10_executive_vip.glb',
    name: 'Mandalay Executive Helicopter',
    kind: 'helicopter',
    x: 493,
    z: 134,
    scale: 1.0,
    r: 7.0,
    speed: 36,
    turn: 1.45,
    length: 14,
    width: 12
  }
])

const asphalt = new THREE.MeshStandardMaterial({
  color: 0x43515f,
  roughness: 0.92
})
const concrete = new THREE.MeshStandardMaterial({
  color: 0x758491,
  roughness: 0.95
})
const paint = new THREE.MeshBasicMaterial({
  color: 0xf2d98b,
  side: THREE.DoubleSide
})
const white = new THREE.MeshBasicMaterial({
  color: 0xf5f5ed,
  side: THREE.DoubleSide
})

function rect (root, x, y, z, w, h, d, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  mesh.receiveShadow = true
  root.add(mesh)
  return mesh
}

function parking (world) {
  const root = new THREE.Group()
  root.name = 'V10 AIRPORT APRONS 10 PARKING BAYS'
  world.city.add(root)
  // Parking is outside the runway x=376..428. Main airport building remains at x=488,z=-198.
  rect(root, 321, 0.162, -200, 79, 0.12, 798, concrete)
  rect(root, 321, 0.227, -200, 73, 0.014, 792, asphalt)
  // Taxiway west of runway; short spurs connect to the new runway.
  for (const z of [-520, -380, -246, -108, 117]) {
    rect(root, 367, 0.178, z, 36, 0.11, 13, concrete)
    rect(root, 368, 0.238, z, 34, 0.012, 0.22, paint)
  }
  for (const s of AIRCRAFT_V10) {
    if (s.kind === 'helicopter') {
      // Isolated helicopter pad; skip the terminal zone rather than paving over it.
      rect(root, s.x, 0.165, s.z, 43, 0.12, 44, concrete)
      rect(root, s.x, 0.24, s.z, 41, 0.014, 42, asphalt)
      const ring = new THREE.Mesh(new THREE.RingGeometry(13, 13.5, 48), paint)
      ring.rotation.x = -Math.PI / 2
      ring.position.set(s.x, 0.253, s.z)
      root.add(ring)
      rect(root, s.x, 0.255, s.z, 6, 0.01, 0.55, white)
      rect(root, s.x, 0.255, s.z, 0.55, 0.01, 6, white)
    } else {
      const r = Math.min(16.2, Math.max(8, s.r * 0.95))
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r, r + 0.28, 64),
        paint
      )
      ring.rotation.x = -Math.PI / 2
      ring.position.set(s.x, 0.248, s.z)
      root.add(ring)
      rect(root, s.x, 0.252, s.z - 16, 1, 0.012, 7, white)
    }
    // Above-ground stand labels (A1..A5, H1..H5), drawn without external assets.
    const can = document.createElement('canvas')
    can.width = 128
    can.height = 64
    const ctx = can.getContext('2d')
    ctx.fillStyle = '#F8E1A0'
    ctx.fillRect(0, 0, 128, 64)
    ctx.fillStyle = '#253542'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 43px system-ui'
    ctx.fillText(s.id, 64, 33)
    const tex = new THREE.CanvasTexture(can)
    tex.colorSpace = THREE.SRGBColorSpace
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 2.1),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    )
    label.rotation.x = -Math.PI / 2
    label.position.set(s.x + (s.kind === 'plane' ? 24 : 17), 0.265, s.z)
    root.add(label)
  }
  return root
}

function freshVehicle (scene, s) {
  const root = new THREE.Group()
  root.name = `V10_${s.id}_${s.name.replace(/\s+/g, '_')}`
  scene.add(root)
  const modelHolder = new THREE.Group()
  root.add(modelHolder)
  return {
    kind: s.kind,
    name: s.name,
    icon: s.kind === 'plane' ? '✈' : '🚁',
    x: s.x,
    z: s.z,
    yaw: Math.PI,
    alt: 0,
    speed: s.speed,
    turn: s.turn,
    r: s.r,
    root,
    modelHolder,
    velocity: 0,
    turnAngle: 0,
    pitchAngle: 0,
    rollAngle: 0,
    rotorSpeed: 6,
    wheelSpinners: [],
    frontSteerPivots: [],
    extraPropellers: [],
    v10: true,
    batch1: true,
    width: s.width,
    length: s.length,
    assetLoaded: true
  }
}

function createUI () {
  const status = document.createElement('div')
  status.id = 'mandalay-aircraft-v10-status'
  status.style.cssText =
    'display:none;position:fixed;bottom:174px;right:18px;z-index:25;border-radius:8px;padding:6px 9px;background:#0e1b26e6;border:1px solid #f5c77a38;color:#ffe0a1;font:600 11px system-ui;pointer-events:none'
  status.textContent = 'Preparing 10 aircraft…'
  document.body.appendChild(status)
  const btn = document.createElement('button')
  btn.id = 'mandalay-aircraft-v10'
  btn.style.cssText =
    'display:none;position:fixed;bottom:202px;right:18px;z-index:26;border:1px solid #e0bf77;border-radius:9px;padding:7px 10px;background:#102230ee;color:#ffdf9f;font:700 12px system-ui;cursor:pointer'
  btn.textContent = '✈ Airport (J)'
  btn.type = 'button'
  document.body.appendChild(btn)
  return { btn, status }
}

function addV102AircraftLights (model, spec) {
  const bb = new THREE.Box3().setFromObject(model)
  if (bb.isEmpty()) return
  const inverse = 1 / (model.scale.x || 1)
  bb.min.multiplyScalar(inverse)
  bb.max.multiplyScalar(inverse)
  const span = bb.max.x - bb.min.x
  const depth = bb.max.z - bb.min.z
  const height = bb.max.y - bb.min.y
  const lamp = (x, y, z, r, color) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(r, 10, 8),
      new THREE.MeshBasicMaterial({ color, toneMapped: false })
    )
    m.position.set(x, y, z)
    m.name = 'V102_nav_light'
    model.add(m)
  }
  const y = bb.min.y + height * (spec.kind === 'plane' ? 0.43 : 0.42)
  if (spec.kind === 'plane') {
    lamp(bb.min.x + 0.3, y, bb.min.z + depth * 0.5, 0.16, 0xff3535)
    lamp(bb.max.x - 0.3, y, bb.min.z + depth * 0.5, 0.16, 0x38ff75)
    lamp(0, bb.max.y - 0.05, bb.min.z + depth * 0.49, 0.21, 0xfff2db)
    lamp(0, bb.min.y + height * 0.31, bb.min.z + depth * 0.06, 0.18, 0xfff8da)
  } else {
    const cabinHalfX = Math.min(1.45, span * 0.14)
    lamp(-cabinHalfX, bb.min.y + height * 0.34, bb.min.z + depth * 0.48, 0.13, 0xff4444)
    lamp(cabinHalfX, bb.min.y + height * 0.34, bb.min.z + depth * 0.48, 0.13, 0x57ff7d)
    lamp(0, bb.min.y + height * 0.42, bb.max.z - depth * 0.12, 0.14, 0xfff1cc)
    lamp(0, bb.min.y + height * 0.30, bb.min.z + depth * 0.08, 0.16, 0xfff1cc)
  }
}

function skin (v, s, model, fleet) {
  v.modelHolder.clear()
  model.name = 'Mandalay_V10_GLTF_' + s.id
  const visualScale = (s.scale || 1) * 0.76
  model.scale.setScalar(visualScale)
  model.traverse(ch => {
    if (ch.isMesh) {
      ch.castShadow = true
      ch.receiveShadow = true
    }
  })
  addV102AircraftLights(model, s)
  v.modelHolder.add(model)
  v.modelHolder.position.y = 0.22 * visualScale
  v.root.visible = fleet.vehicles[0]?.root.visible ?? true
  Object.assign(v, {
    kind: s.kind,
    name: s.name,
    icon: s.kind === 'plane' ? '✈' : '🚁',
    x: s.x,
    z: s.z,
    yaw: Math.PI,
    alt: 0,
    velocity: 0,
    speed: s.speed,
    turn: s.turn,
    r: s.r,
    width: s.width,
    length: s.length,
    turnAngle: 0,
    pitchAngle: 0,
    rollAngle: 0,
    rotorSpeed: 6,
    v10: true,
    batch1: true,
    assetLoaded: true,
    prop: null,
    extraPropellers: [],
    rotor: null,
    secondaryRotor: null,
    tailRotor: null,
    wheelSpinners: [],
    frontSteerPivots: [],
    fanSpinners: [],
    policeStrobes: []
  })
  model.traverse(obj => {
    if (obj.name === 'propeller_front') {
      v.prop = obj
    } else if (obj.name?.startsWith('propeller_')) {
      v.extraPropellers.push(obj)
    }
    if (obj.name === 'rotor_main' || obj.name === 'rotor_main_front') {
      v.rotor = obj
    }
    if (obj.name === 'rotor_secondary_rear') v.secondaryRotor = obj
    if (obj.name === 'rotor_tail') v.tailRotor = obj
    if (obj.name?.startsWith('fan_')) v.fanSpinners.push(obj)
    if (obj.name === 'police_strobe_red' || obj.name === 'police_strobe_blue') {
      v.policeStrobes.push(obj)
    }
  })
  fleet.addHeadlights(v)
  fleet.positionVisual(v)
}

export function installAircraftV10 ({ scene, world, fleet }) {
  if (fleet.__aircraftV10) return fleet.__aircraftV10
  const oldPlanes = fleet.vehicles.filter(v => v.kind === 'plane')
  const oldHelis = fleet.vehicles.filter(v => v.kind === 'helicopter')
  const ui = createUI()
  parking(world)
  const ready = []
  const errors = []
  let travelEnabled = false
  let teleportIndex = -1
  const manager = {
    ready,
    errors,
    specs: AIRCRAFT_V10,
    enableTravel,
    update,
    nearestBoardable,
    safeExit
  }
  fleet.__aircraftV10 = manager

  // Bug Fix 3: Guard against parked-aircraft overlaps during ground taxiing without locking out turns.
  const baseUpdate = fleet.update.bind(fleet)
  fleet.update = function (v, input, dt, w) {
    const prevX = v.x
    const prevZ = v.z
    const result = baseUpdate(v, input, dt, w)
    if ((v.kind === 'plane' || v.kind === 'helicopter') && (v.alt || 0) < 5) {
      const other = fleet.vehicles.find(o => {
        if (o === v || (o.kind !== 'plane' && o.kind !== 'helicopter') || (o.alt || 0) >= 5) {
          return false
        }
        const minDist = (v.r || 4) * 0.62 + (o.r || 4) * 0.62
        const dNew = Math.hypot(v.x - o.x, v.z - o.z)
        const dPrev = Math.hypot(prevX - o.x, prevZ - o.z)
        return dNew < minDist && dNew < dPrev
      })
      if (other) {
        v.x = prevX
        v.z = prevZ
        v.velocity = 0
        fleet.positionVisual(v)
        return 0
      }
    }
    return result
  }

  AIRCRAFT_V10.forEach((s, index) => {
    try {
      const v =
        index < 4
          ? oldPlanes[index]
          : index === 8
          ? oldHelis[0]
          : freshVehicle(scene, s)
      if (!v) throw Error('Legacy aircraft unavailable; game content differs')
      const built = buildV10AircraftModel(s.id)
      skin(v, s, built.g, fleet)
      if (!fleet.vehicles.includes(v)) fleet.vehicles.push(v)
      ready.push(v)
    } catch (e) {
      errors.push(s.id + ': ' + e.message)
      console.error('[Mandalay V10]', e)
    }
  })

  function report () {
    ui.status.textContent =
      `V10 Aircraft: ${ready.length}/10 ready` +
      (errors.length ? ` · ${errors.length} error(s)` : '')
    if (ready.length === 10 && !errors.length) {
      ui.status.textContent = '✓ 10 aircraft ready at the expanded airport'
    }
  }
  report()

  // Bug Fix 4: Drive eVTOL ducted fans + jet intake fans cleanly and alternate Police H3 strobes.
  function update (dt, activeVehicle) {
    const spin = Math.min(dt, 0.045)
    const strobePhase = Math.floor(performance.now() / 160) % 2
    for (const v of ready) {
      const isAct = v === activeVehicle
      const fanSpeed = isAct
        ? ((v.alt || 0) > 0.3 || Math.abs(v.velocity || 0) > 0.5 ? 28 : 14)
        : 4
      for (const f of v.fanSpinners || []) f.rotation.y += spin * fanSpeed
      if (!isAct) {
        if (v.prop) v.prop.rotation.z += spin * 2
        for (const p of v.extraPropellers || []) p.rotation.z += spin * 2
        if (v.rotor) v.rotor.rotation.y += spin * 4
        if (v.secondaryRotor) v.secondaryRotor.rotation.y -= spin * 4
        if (v.tailRotor) v.tailRotor.rotation.x += spin * 5
      }
      if (v.policeStrobes?.length === 2) {
        const [redStrobe, blueStrobe] = v.policeStrobes
        if (redStrobe.material) redStrobe.material.emissiveIntensity = strobePhase === 0 ? 3.2 : 0.25
        if (blueStrobe.material) blueStrobe.material.emissiveIntensity = strobePhase === 1 ? 3.2 : 0.25
      }
    }
  }

  function doorAt (v, side = 1) {
    const lateral = v.kind === 'plane' ? Math.max(4.0, (v.r || 6) * 0.42) : 3.4
    const nose = v.kind === 'plane' ? -(v.length || 20) * 0.26 : -1.4
    const theta = -v.yaw
    const x = side * lateral
    const z = nose
    return {
      x: v.x + x * Math.cos(theta) + z * Math.sin(theta),
      z: v.z - x * Math.sin(theta) + z * Math.cos(theta)
    }
  }

  // Bug Fix 1: Generous boarding radius along both cabin doors and aircraft perimeter for large jets.
  function nearestBoardable (player, fallback = null) {
    let best = null
    let bestDist = Infinity
    for (const v of ready) {
      if (Math.abs((v.alt || 0) - (player.y || 0)) > 2.5) continue
      const centerDist = Math.hypot(player.x - v.x, player.z - v.z)
      const centerLimit = Math.max(8.5, (v.r || 6) + 3.5)
      let doorDist = Infinity
      for (const side of [-1, 1]) {
        const d = doorAt(v, side)
        doorDist = Math.min(doorDist, Math.hypot(player.x - d.x, player.z - d.z))
      }
      if (doorDist < 7.5 || centerDist < centerLimit) {
        const score = Math.min(doorDist, centerDist * 0.85)
        if (score < bestDist) {
          bestDist = score
          best = v
        }
      }
    }
    return best || fallback
  }

  function safeExit (v, w) {
    for (const side of [1, -1]) {
      const pos = doorAt(v, side)
      if (
        !w.waterBlocked(pos.x, pos.z) &&
        !w
          .getCollisionBoxes()
          .some(
            b =>
              pos.x > b.minX - 1 &&
              pos.x < b.maxX + 1 &&
              pos.z > b.minZ - 1 &&
              pos.z < b.maxZ + 1
          )
      ) {
        return pos
      }
    }
    return { x: v.x + 7, z: v.z + 7 }
  }

  // Bug Fix 2: Cleanly exit interiors/vehicles/rooftops on Airport (J) and cycle all 10 aircraft bays.
  function enableTravel ({ player, character, notice, saveProgress, isReady }) {
    if (travelEnabled) return
    travelEnabled = true
    function teleport () {
      if (typeof isReady === 'function' && !isReady()) return
      if (!ready.length) {
        notice('Airport aircraft models still loading.')
        return
      }
      if (player.inside) {
        player.inside = false
        world.switchInterior?.(false)
        fleet.setVisible?.(true)
      }
      if (player.ride) {
        player.ride.velocity = 0
        player.ride = null
        character.setVisible(true)
        character.resetRiding?.()
      }
      player.roofPad = null

      teleportIndex = (teleportIndex + 1) % ready.length
      const target = ready[teleportIndex]
      const spec = AIRCRAFT_V10[teleportIndex] || {}
      const d = doorAt(target, 1)
      const candidates = [
        [d.x, d.z],
        [doorAt(target, -1).x, doorAt(target, -1).z],
        [target.x + (target.r || 6) + 2.5, target.z]
      ]
      const p =
        candidates.find(
          ([x, z]) =>
            !world.waterBlocked(x, z) &&
            !world
              .getCollisionBoxes()
              .some(
                b =>
                  x > b.minX - 1 &&
                  x < b.maxX + 1 &&
                  z > b.minZ - 1 &&
                  z < b.maxZ + 1
              )
        ) || candidates[0]
      const faceYaw = Math.atan2(target.x - p[0], -(target.z - p[1]))
      Object.assign(player, {
        x: p[0],
        z: p[1],
        y: 0,
        yaw: faceYaw,
        vy: 0,
        grounded: true
      })
      character.setPosition(player.x, 0, player.z, player.yaw)
      notice(`✈ ${spec.id || ''} ${target.name} — Press E to board (J for next)`)
      saveProgress()
    }
    ui.btn.addEventListener('click', teleport)
    window.addEventListener('keydown', evt => {
      if (
        evt.code !== 'KeyJ' ||
        evt.repeat ||
        evt.ctrlKey ||
        evt.metaKey ||
        evt.altKey
      ) {
        return
      }
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        return
      }
      teleport()
    })
  }
  return manager
}
