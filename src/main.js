import { installV102AirportProtection, finalizeV102AirportProtection } from './v102-airport-protection.js'
import { installShanYoma, SHAN_YOMA_CONFIG, MAIN_ROAD_SAMPLES, DIRT_ROAD_SAMPLES } from './shan-yoma/index.js'
import { MANDALAY_HILL_CONFIG, HILL_ROAD_SAMPLES } from './mandalay-hill/index.js'
import { installV11GtaCity, MANDALAY_OVERLOOK } from './v11-gta-city.js'
import { installV92Environment } from './v92-environment.js'
import { installMandalayRemaster } from './v80-city-remaster.js'
import * as THREE from 'three'
import { World, MAP_HALF, ROADS_X, ROADS_Z, RIVER } from './world.js'
import { PALACE, BRIDGES, ROOFTOPS } from './v5layout.js'
import { CityLife } from './citylife.js'
import { TrafficV9 } from './v9-traffic.js'
import { TimeCycle } from './timecycle.js'
import { formatClock } from './gameclock.js'
import { WeatherSystem, nextWeather } from './weather.js'
import { Character } from './character.js'
import { isVehicleStopped, vehicleSpeedMph, gameAltitudeKm, FLIGHT_RULES } from './v106-flight-rules.js' // ML_V106_FLIGHT_RULES // ML_V1061_SMOOTH_FLIGHT
import { Vehicles } from './vehicles.js'
import { installAircraftV10 } from './aircraft-v10.js'
import { TouchControls } from './touchcontrols.js'
import {
  forward,
  turnYaw,
  sweptMove,
  integrateJump,
  distance2,
  clamp,
  worldBounds
} from './physics.js'
import { installMandalayMap } from './mandalay-map.js'
import './style.css'

const $ = id => document.getElementById(id)
const canvas = $('viewport')
const touch = new TouchControls()
const isMobile = window.matchMedia('(pointer: coarse)').matches

let renderer

try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    powerPreference: 'high-performance'
  })
} catch (error) {
  const fatal = document.createElement('div')
  fatal.style.cssText =
    'position:fixed;inset:0;z-index:100;background:#102a38;color:white;display:grid;place-items:center;padding:24px;text-align:center'
  fatal.textContent =
    'Unable to start 3D. Please enable WebGL or update your browser and graphics drivers.'
  document.body.appendChild(fatal)
  throw error
}

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio || 1, isMobile ? 1.4 : 2)
)
renderer.setSize(innerWidth, innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.33
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

const scene = new THREE.Scene()
scene.background = new THREE.Color(0xb4dce9)
scene.fog = new THREE.FogExp2(0xb4dce9, 0.0014)

const hemi = new THREE.HemisphereLight(0xe6f6ff, 0x81956c, 2)
scene.add(hemi)

const sun = new THREE.DirectionalLight(0xffe5b2, 2.35)
sun.position.set(-70, 125, 65)
sun.castShadow = true
sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048)
sun.shadow.camera.left = -185
sun.shadow.camera.right = 185
sun.shadow.camera.top = 185
sun.shadow.camera.bottom = -185
sun.shadow.camera.near = 1
sun.shadow.camera.far = 520
sun.shadow.bias = -0.00025
sun.shadow.camera.updateProjectionMatrix()
scene.add(sun)

const camera = new THREE.PerspectiveCamera(
  58,
  innerWidth / innerHeight,
  0.65,
  3800
)
camera.position.set(5, 10, 18)

installMandalayRemaster(World, { mobile: isMobile, fencesPresent: true, farmsPresent: true })
installV92Environment(World)
installV11GtaCity(World, { mobile: isMobile })
installShanYoma(World, { mobile: isMobile })
installV102AirportProtection(World)
const world = new World(scene)
finalizeV102AirportProtection(world)

const cityLife = new CityLife(world)
const character = new Character(scene)
const fleet = new Vehicles(scene)
const aircraftV10 = installAircraftV10({ scene, world, fleet })
const trafficV9 = new TrafficV9(world, cityLife, fleet)
const dayNight = new TimeCycle(scene, renderer, sun, hemi)
const weather = new WeatherSystem(scene)

const LEGACY_SAVE = 'mandalay-life-v4-alpha'
const V7_SAVE = 'mandalay-life-v7-progress'

function readSave (key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {}
  } catch {
    return {}
  }
}

const legacy = readSave(LEGACY_SAVE)
const previous = readSave(V7_SAVE)

const data = {
  coins: Number.isFinite(legacy.coins) ? legacy.coins : 160,
  jobs: Number.isFinite(legacy.jobs) ? legacy.jobs : 0,
  ownPlot: !!legacy.ownPlot,
  house: !!legacy.house,
  trees: clamp(Number(legacy.trees) || 0, 0, 12)
}

function saveWallet () {
  try {
    localStorage.setItem(LEGACY_SAVE, JSON.stringify(data))
  } catch {}
}

world.updatePlot(data)

const spawn = previous.player || {}
const validCoord = v => Number.isFinite(v) && Math.abs(v) < MAP_HALF - 25

const player = {
  x: validCoord(spawn.x) ? spawn.x : 0,
  y: 0,
  z: validCoord(spawn.z) ? spawn.z : 16,
  yaw: Number.isFinite(spawn.yaw) ? spawn.yaw : 0,
  vx: 0,
  vz: 0,
  moveSpeed: 0,
  turnRate: 0,
  landTimer: 0,
  vy: 0,
  grounded: true,
  ride: null,
  inside: false,
  fromDoor: null,
  roofPad: null
}

/* MANDALAY_V82_SAFE_START */
// V8 city infill can cover previously saved player positions.
// Resume at the nearest CLEAR road instead of inside newly generated walls.
function v82FindSafeStreet (fromX, fromZ) {
  const blockers = world.getCollisionBoxes(false).concat(cityLife.getCollisionBoxes(), trafficV9.getCollisionBoxes())
  const palace = world.palace
  const roadOffsets = [[0, 17], [0, -17], [17, 0], [-17, 0], [0, 0]]
  let best = null
  let bestD2 = Infinity
  for (const x of ROADS_X) {
    for (const z of ROADS_Z) {
      for (const [dx, dz] of roadOffsets) {
        const px = x + dx
        const pz = z + dz
        const d2 = (px - fromX) ** 2 + (pz - fromZ) ** 2
        if (d2 >= bestD2) continue
        if (Math.abs(px) > MAP_HALF - 28 || Math.abs(pz) > MAP_HALF - 28) continue
        // The airfield, palace and moat are not public street spawn areas.
        if (px > 255 && px < 635 && pz > -655 && pz < 255) continue
        if (palace && Math.abs(px - palace.x) < palace.outerHalf + 13 &&
            Math.abs(pz - palace.z) < palace.outerHalf + 13) continue
        if (world.waterBlocked(px, pz)) continue
        const radius = 2.7
        const blocked = blockers.some(b => {
          const bx = Math.max(b.minX, Math.min(px, b.maxX))
          const bz = Math.max(b.minZ, Math.min(pz, b.maxZ))
          return (px - bx) ** 2 + (pz - bz) ** 2 < radius ** 2
        })
        if (blocked) continue
        bestD2 = d2
        best = { x: px, z: pz }
      }
    }
  }
  return best
}

// Force a clear street spawn for V8/V8.1 only; preserve everything else.
if (world.__v80) {
  const v82Start = v82FindSafeStreet(player.x, player.z)
  if (v82Start) {
    player.x = v82Start.x
    player.z = v82Start.z
  }
}

// Emergency escape while playing: press P. Existing game controls untouched.
function v82RescuePlayer () {
  if (player.ride) {
    notice('Exit the vehicle with E before using P to escape.')
    return
  }
  const safe = v82FindSafeStreet(player.x, player.z)
  if (!safe) {
    notice('No clear road found. Try restarting the game.')
    return
  }
  if (player.inside) {
    player.inside = false
    world.switchInterior(false)
    fleet.setVisible(true)
  }
  player.roofPad = null
  player.fromDoor = null
  player.x = safe.x
  player.z = safe.z
  player.y = 0
  player.vy = 0
  player.grounded = true
  character.setVisible(true)
  character.setPosition(player.x, 0, player.z, player.yaw)
  syncFreeCam(player.yaw)
  camera.position.set(player.x, 7, player.z + 10)
  saveProgress()
  notice('Moved to a clear street. Press P anytime you get stuck.')
}
/* END_MANDALAY_V82_SAFE_START */

let orbit = 0
let freeCamYaw = player.yaw
let zoom = isMobile ? 15 : 12
let verticalAngle = 0
let lastSimX = player.x
let lastSimZ = player.z

function syncFreeCam (yaw = player.yaw) {
  freeCamYaw = yaw
  orbit = 0
  player.vx = 0
  player.vz = 0
  player.moveSpeed = 0
  player.turnRate = 0
  lastSimX = player.x
  lastSimZ = player.z
}
let radarRadius = 240
let playing = false
let paused = true
let clock = 0
let earnDistance = 0
let mission = null
let missionId = Number.isInteger(previous.missionId) ? previous.missionId : 0
let lastTime = performance.now()
let toastTime = 0
let mouseDown = false
let lastX = 0
let lastY = 0
let frames = 0
let autosaveTimer = 0
let previousTouchJump = false

const pressed = new Set()

// Creative Mandalay city atlas: full map, waypoints, landmarks and mobile MAP button.
let mapWasPaused = true
const royalCityMap = installMandalayMap({
  scene,
  world,
  player,
  fleet,
  trafficV9,
  character,
  notice,
  saveProgress,
  getMission: () => mission,
  isReady: () => playing && !paused &&
    document.getElementById('helpOverlay')?.classList.contains('hidden'),
  onPauseChange: opened => {
    if (opened) {
      mapWasPaused = paused
      paused = true
      pressed.clear()
    } else {
      paused = mapWasPaused
    }
  }
})


if (Number.isInteger(previous.avatar) && previous.avatar >= 0) {
  character.loadAvatar(previous.avatar)
}

if (typeof previous.weather === 'string') {
  weather.setMode(previous.weather)
}

if (previous.mission && Number.isInteger(previous.mission.destinationIndex)) {
  const destination = world.destinations[previous.mission.destinationIndex]

  if (destination) {
    mission = {
      destination,
      reward: previous.mission.reward || 90
    }
  }
}

function saveProgress () {
  saveWallet()

  const destinationIndex = mission
    ? world.destinations.indexOf(mission.destination)
    : -1

  const progress = {
    player: {
      x: player.x,
      z: player.z,
      yaw: player.yaw
    },
    avatar: character.avatarIndex,
    weather: weather.mode,
    missionId,
    mission:
      destinationIndex >= 0
        ? { destinationIndex, reward: mission.reward }
        : null
  }

  try {
    localStorage.setItem(V7_SAVE, JSON.stringify(progress))
  } catch {}
}

function notice (message) {
  const node = $('toast')
  if (!node) return

  node.textContent = message
  node.classList.add('show')
  toastTime = 3.3
}

function afford (amount) {
  if (data.coins < amount) {
    notice(`Need ${amount - data.coins} more coins.`)
    return false
  }

  data.coins -= amount
  saveWallet()
  return true
}

const nearPlot = () =>
  !player.inside && !player.roofPad && distance2(player, world.plot) < 22

const nearPoint = (p, r = 8) =>
  !player.inside && !player.roofPad && distance2(player, p) < r

function interact () {
  if (player.inside) {
    if (world.nearStairs(player)) {
      if (world.interiorFloor < world.maxInteriorFloors - 1) {
        world.setInteriorFloor(world.interiorFloor + 1)
        player.y = world.insideBaseY
        player.vy = 0
        player.grounded = true

        notice(
          `Floor ${world.interiorFloor + 1}/${
            world.maxInteriorFloors
          }. Q to descend.`
        )
      } else {
        notice('Top floor. Press Q near the stairs to go down.')
      }
      return
    }

    if (world.getNearDoor(player, true)) {
      player.inside = false
      world.switchInterior(false)
      fleet.setVisible(true)

      player.x = player.fromDoor?.x ?? 0
      player.z = (player.fromDoor?.z ?? 0) + 1.1
      player.y = 0
      player.vy = 0
      player.grounded = true
      syncFreeCam(player.yaw)

      camera.position.set(player.x, 6, player.z + 9)
      notice('Back outside.')
    } else {
      notice('Use the entrance to exit, or E / Q near the stairs.')
    }

    saveProgress()
    return
  }

  if (player.ride) {
    const v = player.ride
    const isGround = v.kind === 'car' || v.kind === 'bus' || v.kind === 'motorbike' || v.kind === 'bicycle'
    if (isGround && !pressed.has('KeyW') && !pressed.has('ArrowUp') && Math.abs(v.velocity || 0) * 3.6 <= 55) {
      v.velocity = 0
      v.cruiseTimer = 0
    }

    // V10.6: no one can disembark from ANY moving vehicle, including boats.
    if (!isVehicleStopped(v)) {
      const exitUnit = v.kind === 'plane' || v.kind === 'helicopter' ? 'm/h' : 'km/h'
      const exitVal = v.kind === 'plane' || v.kind === 'helicopter'
        ? vehicleSpeedMph(v).toFixed(1)
        : (Math.abs(v.velocity || 0) * 3.6).toFixed(1)
      notice(`Stop ${v.name} completely before exiting (${exitVal} ${exitUnit}).`)
      return
    }

    if (
      (v.kind === 'plane' || v.kind === 'helicopter') &&
      v.alt > 1 &&
      !v.onPad
    ) {
      notice('Land your aircraft first!')
      return
    }

    if (v.kind === 'boat' && v.x < RIVER.maxX - 13) {
      notice('Return near the eastern riverbank to disembark.')
      return
    }

    player.ride = null
    freeCamYaw = camYaw
    orbit = 0
    player.vx = 0
    player.vz = 0
    player.moveSpeed = 0
    player.turnRate = 0
    character.setVisible(true)
    character.resetRiding()

    if (v.kind === 'helicopter' && v.onPad && v.onPad.y > 3) {
      player.roofPad = v.onPad
      player.x = v.onPad.x + 5.1
      player.z = v.onPad.z
      player.y = v.onPad.y
      player.vy = 0
      player.grounded = true

      notice('Rooftop helipad. E to board, R to return to street.')
    } else if (v.kind === 'boat') {
      player.x = RIVER.maxX + 8
      player.z = v.z
      player.y = 0
      notice(`Disembarked ${v.name}.`)
    } else {
      const f = forward(v.yaw)

      const exits = [
        [v.x + f.z * 5, v.z - f.x * 5],
        [v.x - f.z * 5, v.z + f.x * 5],
        [v.x - f.x * 5, v.z - f.z * 5]
      ]

      const pos = exits.find(
        ([x, z]) =>
          !world.waterBlocked(x, z) &&
          !world
            .getCollisionBoxes()
            .some(
              b =>
                x >= b.minX - 0.8 &&
                x <= b.maxX + 0.8 &&
                z >= b.minZ - 0.8 &&
                z <= b.maxZ + 0.8
            )
      )

      const v10Exit = v.v10 ? aircraftV10.safeExit(v, world) : null
      player.x = v10Exit?.x ?? pos?.[0] ?? v.x
      player.z = v10Exit?.z ?? pos?.[1] ?? v.z + 6
      player.y = world.groundHeightAt(player.x, player.z, v.groundY || 0)
      player.vy = 0
      player.grounded = true
      lastSimX = player.x
      lastSimZ = player.z

      notice(`Exited ${v.name}`)
    }

    lastSimX = player.x
    lastSimZ = player.z
    if (v.claimedFromTraffic) trafficV9.onLeaveVehicle(v)
    saveProgress()
    return
  }

  if (!player.roofPad) {
    // V9: E boards the nearest moving or stopped road vehicle immediately.
    const passingCar = trafficV9.nearest(player, 8.5)
    if (passingCar) {
      const claimed = trafficV9.claim(passingCar)
      if (claimed) {
        player.ride = claimed
        player.x = claimed.x
        player.z = claimed.z
        player.y = claimed.groundY || 0
        player.yaw = claimed.yaw
        player.roofPad = null
        character.setVisible(false)
        syncFreeCam(player.yaw)
        notice(`Driving ${claimed.name}. WASD steer, Shift fast, E exit.`)
        return
      }
    }
    const door = world.getNearDoor(player)

    if (door) {
      player.fromDoor = {
        x: door.x,
        z: door.z
      }

      player.inside = true
      world.switchInterior(true, door)
      fleet.setVisible(false)

      player.x = 0
      player.z = 4.7
      player.y = 0
      player.yaw = 0
      syncFreeCam(player.yaw)

      camera.position.set(0, 5.8, 9)
      notice(`Entered ${door.name}.`)
      return
    }
  }

  const vehicle = aircraftV10.nearestBoardable(player, fleet.nearest(player, player.roofPad ? 9 : 6.5))

  if (vehicle) {
    if (player.roofPad) {
      if (
        vehicle.kind !== 'helicopter' ||
        vehicle.onPad?.id !== player.roofPad.id
      ) {
        notice('Only the helicopter on this rooftop can be boarded.')
        return
      }
    } else if (
      (vehicle.kind === 'plane' || vehicle.kind === 'helicopter') &&
      vehicle.alt > 1.3
    ) {
      notice('Wait for the aircraft to land before boarding.')
      return
    }

    player.ride = vehicle
    player.roofPad = null
    player.x = vehicle.x
    player.z = vehicle.z
    player.y = vehicle.kind === 'plane' || vehicle.kind === 'helicopter' ? vehicle.alt : (vehicle.groundY || 0)
    player.yaw = vehicle.yaw

    character.setVisible(
      vehicle.kind === 'bicycle' || vehicle.kind === 'motorbike'
    )

    syncFreeCam(player.yaw)

    notice(
      `${vehicle.name}: move/steer, E to exit${
        vehicle.kind === 'plane' || vehicle.kind === 'helicopter'
          ? ', Jump to climb'
          : ''
      }`
    )
    return
  }

  notice('Move near a vehicle or entrance, then press E / INTERACT.')
}

function delivery () {
  if (player.inside || player.roofPad) {
    notice('Return to street level to do a delivery.')
    return
  }

  if (!mission) {
    if (!nearPoint(world.depot, 14)) {
      notice('Find the Delivery Depot on the map first.')
      return
    }

    const destination =
      world.destinations[missionId++ % world.destinations.length]

    mission = {
      destination,
      reward: 65 + (missionId % 3) * 25
    }

    notice(`Parcel collected! Deliver to ${destination.name}.`)
  } else if (!nearPoint(mission.destination, 14)) {
    notice(`Go to ${mission.destination.name}.`)
    return
  } else {
    data.jobs += 1
    data.coins += mission.reward

    notice(`Delivery complete! +${mission.reward} coins`)

    mission = null
  }

  saveProgress()
}

function buy () {
  if (!nearPlot()) {
    return notice('Go to the highlighted property to buy land.')
  }

  if (data.ownPlot) {
    return notice('This land is already yours!')
  }

  if (afford(world.plot.price)) {
    data.ownPlot = true
    world.updatePlot(data)
    notice('You own your first property!')
    saveProgress()
  }
}

function build () {
  if (!nearPlot()) {
    return notice('Go to your property to build.')
  }

  if (!data.ownPlot) {
    return notice('Buy land first (B).')
  }

  if (data.house) {
    return notice('Your house is already built.')
  }

  if (afford(world.plot.housePrice)) {
    data.house = true
    world.updatePlot(data)
    notice('House completed! Enter through its front door.')
    saveProgress()
  }
}

function plant () {
  if (!nearPlot() || !data.ownPlot) {
    return notice('Buy land and stand nearby to plant.')
  }

  if (data.trees >= 12) {
    return notice('Your garden is full.')
  }

  if (afford(world.plot.treePrice)) {
    data.trees += 1
    world.updatePlot(data)
    notice('Tree planted!')
    saveProgress()
  }
}

function changeAvatar () {
  notice(`Character: ${character.changeOutfit()}`)
  saveProgress()
}

function changeWeather () {
  weather.setMode(nextWeather(weather.mode))
  weather.unlockAudio()
  notice(`Weather: ${weather.label}`)
  saveProgress()
}

function stairsDown () {
  if (!player.inside || !world.nearStairs(player)) {
    return notice('Find indoor stairs first.')
  }

  if (world.interiorFloor === 0) {
    return notice('Already on the ground floor.')
  }

  world.setInteriorFloor(world.interiorFloor - 1)
  player.y = world.insideBaseY
  player.vy = 0
  player.grounded = true

  notice(`Floor ${world.interiorFloor + 1}/${world.maxInteriorFloors}.`)
}

function exitRoof () {
  if (!player.roofPad || player.ride) {
    return notice('You must be on a rooftop helipad.')
  }

  const pad = player.roofPad
  player.roofPad = null

  player.x = pad.x
  player.z = pad.z + 14.5
  player.y = 0
  player.vy = 0
  player.grounded = true
  syncFreeCam(player.yaw)

  notice('Returned to street level.')
  saveProgress()
}

let wantedLevel = 3
let activeVista = 'east'

const VISTAS_360 = {
  north: {
    x: 199,
    y: 46,
    z: -1156,
    yaw: -2.45,
    zoom: 4.5,
    verticalAngle: -0.24,
    label: 'N (North) – Mandalay Hill Summit Parking'
  },
  east: {
    x: 244,
    y: 59.5,
    z: -1208,
    yaw: -2.30,
    zoom: 4.5,
    verticalAngle: -0.26,
    label: 'E (East) – Mandalay Hill Panoramic Viewpoint & Palace'
  },
  south: {
    x: -18,
    y: 12.5,
    z: -365,
    yaw: Math.PI,
    zoom: 3.9,
    verticalAngle: -0.26,
    label: 'S (South) – Downtown Mandalay'
  },
  west: {
    x: -888,
    y: 0,
    z: -115,
    yaw: -0.84,
    zoom: 3.85,
    verticalAngle: -0.28,
    label: 'W (West) – Irrawaddy River & Bridge'
  }
}

function jumpToVista (vistaName = 'east') {
  const v = VISTAS_360[vistaName] || VISTAS_360.east
  if (!playing) {
    weather.unlockAudio()
    resume()
  }
  if (player.inside) {
    player.inside = false
    world.switchInterior(false)
    fleet.setVisible(true)
  }
  if (player.ride) {
    const ride = player.ride
    player.ride = null
    freeCamYaw = camYaw
    orbit = 0
    player.vx = 0
    player.vz = 0
    player.moveSpeed = 0
    player.turnRate = 0
    character.setVisible(true)
    character.resetRiding()
    if (ride.claimedFromTraffic) trafficV9.onLeaveVehicle(ride)
  }
  player.roofPad = null
  player.vy = 0
  player.grounded = true
  activeVista = vistaName in VISTAS_360 ? vistaName : 'east'

  player.x = v.x
  player.y = v.y
  player.z = v.z
  player.yaw = v.yaw
  syncFreeCam(player.yaw)
  verticalAngle = v.verticalAngle
  zoom = v.zoom

  dayNight.start = 18.45 * 3600 - dayNight.elapsed * 180
  dayNight.update(0, player)
  world.setTimeOfDay(dayNight.hour, dayNight.night)
  character.setPosition(player.x, player.y, player.z, player.yaw)
  renderCamera(1)

  document.querySelectorAll('#gta360Bar [data-vista]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.vista === activeVista)
  })

  notice(`360° View: ${v.label}`)
  saveProgress()
}

const action = {
  KeyP: v82RescuePlayer,
  KeyE: interact,
  KeyF: delivery,
  KeyB: buy,
  KeyH: build,
  KeyT: plant,
  KeyC: changeAvatar,
  KeyV: changeWeather,
  KeyO: () => jumpToVista('east'),
  KeyQ: stairsDown,
  KeyR: exitRoof
}

function jumpOnFoot () {
  if (!player.ride && player.grounded) {
    player.vy = 9.4
    player.grounded = false
  }
}

window.addEventListener('keydown', event => {
  if (
    ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
      event.code
    )
  ) {
    event.preventDefault()
  }

  pressed.add(event.code)

  if (event.code === 'Escape' && playing && !event.repeat) {
    paused = !paused

    $('helpOverlay')?.classList.toggle('hidden', !paused)

    pressed.clear()
    return
  }

  if (!event.repeat && playing && !paused) {
    action[event.code]?.()

    if (event.code === 'Space') {
      jumpOnFoot()
    }
  }
})

window.addEventListener('keyup', event => pressed.delete(event.code))

window.addEventListener('blur', () => {
  pressed.clear()
  if (playing) saveProgress()
})

window.addEventListener('pagehide', saveProgress)

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pressed.clear()
    if (playing) saveProgress()
  }
})

canvas.addEventListener('pointerdown', event => {
  mouseDown = true
  lastX = event.clientX
  lastY = event.clientY
  canvas.setPointerCapture(event.pointerId)
})

canvas.addEventListener('pointerup', () => {
  mouseDown = false
})

canvas.addEventListener('pointercancel', () => {
  mouseDown = false
})

canvas.addEventListener('pointermove', event => {
  if (!mouseDown) return

  const dx = (event.clientX - lastX) * 0.006
  if (player.ride) {
    orbit = clamp(orbit + dx, -2.1, 2.1)
  } else {
    freeCamYaw += dx
  }

  verticalAngle = clamp(
    verticalAngle + (event.clientY - lastY) * 0.004,
    -0.5,
    0.8
  )

  lastX = event.clientX
  lastY = event.clientY
})

canvas.addEventListener(
  'wheel',
  event => {
    event.preventDefault()

    zoom = clamp(zoom + event.deltaY * 0.014, 3.4, 45)
  },
  { passive: false }
)

function resume () {
  playing = true
  paused = false

  $('startOverlay')?.classList.add('hidden')
  $('helpOverlay')?.classList.add('hidden')

  pressed.clear()
}

$('startButton')?.addEventListener('click', () => {
  weather.unlockAudio()
  resume()
  notice('Welcome to Mandalay Life V7.0!')
})

$('resumeButton')?.addEventListener('click', resume)

$('closeHelp')?.addEventListener('click', resume)

$('helpButton')?.addEventListener('click', () => {
  if (!playing) return

  paused = true
  pressed.clear()

  $('helpOverlay')?.classList.remove('hidden')
})

$('weatherToggle')?.addEventListener('click', changeWeather)

let lightsForced = false
let camPresetIdx = 0
let quickJumpIdx = 0
let fuelLevel = 84
let energyLevel = 78
let hornAudioCtx = null

function playVehicleHorn () {
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    if (!hornAudioCtx) hornAudioCtx = new AC()
    if (hornAudioCtx.state === 'suspended') hornAudioCtx.resume()
    const now = hornAudioCtx.currentTime
    const gain = hornAudioCtx.createGain()
    gain.gain.setValueAtTime(0.001, now)
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
    gain.connect(hornAudioCtx.destination)
    for (const freq of [415, 523]) {
      const osc = hornAudioCtx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(freq, now)
      osc.connect(gain)
      osc.start(now)
      osc.stop(now + 0.29)
    }
  } catch {}
  const btn = $('hudHornBtn')
  if (btn) {
    btn.classList.add('active')
    setTimeout(() => btn.classList.remove('active'), 240)
  }
}

$('topLocationPill')?.addEventListener('click', () => royalCityMap.open())
$('sideMenuBtn')?.addEventListener('click', () => royalCityMap.open())
$('hudWeatherBtn')?.addEventListener('click', changeWeather)
$('hudProfileBtn')?.addEventListener('click', changeAvatar)
$('sideAvatarBtn')?.addEventListener('click', changeAvatar)

$('sideBagBtn')?.addEventListener('click', () => {
  const card = document.querySelector('.objectiveCard')
  const hidden = card?.classList.toggle('hidden')
  $('sideBagBtn')?.classList.toggle('active', !hidden)
  $('phonePopover')?.classList.add('hidden')
  $('sidePhoneBtn')?.classList.remove('active')
})

$('sidePhoneBtn')?.addEventListener('click', () => {
  const phone = $('phonePopover')
  const hidden = phone?.classList.toggle('hidden')
  $('sidePhoneBtn')?.classList.toggle('active', !hidden)
  document.querySelector('.objectiveCard')?.classList.add('hidden')
  $('sideBagBtn')?.classList.remove('active')
})

document.querySelectorAll('#phonePopover [data-phone-action]').forEach(btn => {
  btn.addEventListener('click', () => {
    $('phonePopover')?.classList.add('hidden')
    $('sidePhoneBtn')?.classList.remove('active')
    const act = btn.dataset.phoneAction
    if (act === 'airport') document.getElementById('mandalay-aircraft-v10')?.click()
    else if (act === 'map') royalCityMap.open()
    else if (act === 'vista-east') jumpToVista('east')
    else if (act === 'vista-west') jumpToVista('west')
    else if (act === 'delivery' && playing && !paused) delivery()
  })
})

$('hudLightsBtn')?.addEventListener('click', () => {
  lightsForced = !lightsForced
  $('hudLightsBtn')?.classList.toggle('active', lightsForced)
  fleet.setNightMode(lightsForced ? 1 : dayNight.night, player.ride)
  notice(lightsForced ? 'Headlights ON' : 'Headlights AUTO')
})

$('hudHornBtn')?.addEventListener('click', playVehicleHorn)
$('hudVehicleBtn')?.addEventListener('click', () => {
  if (playing && !paused) interact()
})

$('hudCameraBtn')?.addEventListener('click', () => {
  const presets = [12, 16.5, 23, 7.5]
  camPresetIdx = (camPresetIdx + 1) % presets.length
  zoom = presets[camPresetIdx]
  notice('Camera view updated.')
})

$('bottomDestPill')?.addEventListener('click', () => {
  if (!playing || paused) return
  if (player.ride || player.inside) {
    royalCityMap.open()
    return
  }
  const dest = $('locationWatermark')?.textContent || ''
  if (dest.includes('Airport')) {
    document.getElementById('mandalay-aircraft-v10')?.click()
    return
  }
  const stops = [
    () => {
      const s = v82FindSafeStreet(0, 16)
      if (!s) return
      Object.assign(player, { x: s.x, z: s.z, y: 0, vy: 0, grounded: true, roofPad: null })
      character.setPosition(player.x, 0, player.z, player.yaw)
      syncFreeCam(player.yaw)
      notice('Arrived at Downtown Mandalay.')
    },
    () => {
      Object.assign(player, { x: PALACE.x, z: PALACE.z + PALACE.outerHalf + 18, y: 0, vy: 0, grounded: true, roofPad: null })
      character.setPosition(player.x, 0, player.z, player.yaw)
      syncFreeCam(player.yaw)
      notice('Arrived at Mandalay Royal Palace.')
    },
    () => jumpToVista('east'),
    () => document.getElementById('mandalay-aircraft-v10')?.click()
  ]
  stops[quickJumpIdx++ % stops.length]()
  saveProgress()
})

// Additional mobile actions
function addMobileExtraActions () {
  const buttons = document.querySelector('.mobileButtons')

  if (!buttons) return

  const more = document.createElement('button')
  more.type = 'button'
  more.className = 'mobileBtn'
  more.textContent = 'MORE'
  buttons.appendChild(more)

  const panel = document.createElement('div')

  panel.style.cssText =
    'display:none;position:fixed;right:12px;bottom:calc(240px + env(safe-area-inset-bottom,0px));z-index:18;padding:10px;border-radius:16px;background:#142635ed;border:1px solid #ffffff33;grid-template-columns:repeat(2,70px);gap:8px;max-height:48vh;overflow:auto'

  for (const [label, fn] of [
    ['BUY', buy],
    ['HOUSE', build],
    ['TREE', plant],
    ['DOWN', stairsDown],
    ['ROOF', exitRoof]
  ]) {
    const button = document.createElement('button')

    button.type = 'button'
    button.className = 'mobileBtn'
    button.textContent = label

    button.addEventListener('click', () => {
      if (playing && !paused) fn()
      panel.style.display = 'none'
    })

    panel.appendChild(button)
  }

  document.body.appendChild(panel)

  more.addEventListener('click', () => {
    panel.style.display = panel.style.display === 'grid' ? 'none' : 'grid'
  })
}

addMobileExtraActions()
aircraftV10.enableTravel({
  player,
  character,
  notice,
  saveProgress,
  isReady: () => playing && !paused && !royalCityMap.isOpen()
})

function input () {
  const m = touch.getMoveState()

  return {
    forward: pressed.has('KeyW') || pressed.has('ArrowUp') || m.forward,

    back: pressed.has('KeyS') || pressed.has('ArrowDown') || m.back,

    left: pressed.has('KeyA') || pressed.has('ArrowLeft') || m.left,

    right: pressed.has('KeyD') || pressed.has('ArrowRight') || m.right,

    fast: pressed.has('ShiftLeft') || pressed.has('ShiftRight') || m.fast,

    jump: pressed.has('Space') || m.jump,

    analogX: m.analogX || 0,

    analogY: m.analogY || 0
  }
}

function processTouch () {
  const delta = touch.consumeCameraDelta()

  if (player.ride) {
    orbit = clamp(orbit + delta.x * 0.008, -2.1, 2.1)
  } else {
    freeCamYaw += delta.x * 0.008
  }

  verticalAngle = clamp(verticalAngle + delta.y * 0.005, -0.5, 0.8)

  const clicks = touch.consumeClicks()

  if (clicks.interact) interact()
  if (clicks.delivery) delivery()
  if (clicks.weather) changeWeather()
  if (clicks.avatar) changeAvatar()

  const jumping = touch.buttons.jump

  if (jumping && !previousTouchJump) {
    jumpOnFoot()
  }

  previousTouchJump = jumping
}

function simulate (dt) {
  processTouch()

  const i = input()
  aircraftV10.update(dt, player.ride)
  clock += dt

  dayNight.update(dt, player)
  weather.update(dt, player, dayNight)
  world.setWeather(weather.kind)
  cityLife.update(dt, dayNight.night, player.ride)

  trafficV9.update(dt, player.ride, player)
  world.liveCollisionBoxes = cityLife.getCollisionBoxes().concat(trafficV9.getCollisionBoxes())

  if (player.ride) {
    const v = player.ride
    const beforeX = v.x
    const beforeZ = v.z

    fleet.update(v, i, dt, world)

    player.x = v.x
    player.z = v.z

    player.y = v.kind === 'plane' || v.kind === 'helicopter' ? v.alt : (v.groundY || 0)

    player.yaw = v.yaw

    if (v.kind === 'bicycle' || v.kind === 'motorbike') {
      const f = forward(v.yaw)

      const rearOffset = v.kind === 'motorbike' ? -0.55 : -0.36

      const seatOffsetY = v.kind === 'motorbike' ? 0.02 : 0.61

      character.setVisible(true)

      character.setPosition(
        player.x + f.x * rearOffset,
        seatOffsetY,
        player.z + f.z * rearOffset,
        player.yaw
      )

      character.animateRiding(dt, v.kind, Math.abs(v.velocity))
    }

    const actualDistance = Math.hypot(v.x - beforeX, v.z - beforeZ)

    earnDistance += actualDistance

    if (earnDistance >= 110) {
      const rewardCount = Math.floor(earnDistance / 110)

      earnDistance -= rewardCount * 110

      data.coins += rewardCount * 6
      saveWallet()

      notice(`+${rewardCount * 6} coins for exploring!`)
    }
  } else {
    if (Math.hypot(player.x - lastSimX, player.z - lastSimZ) > 12) {
      freeCamYaw = player.yaw
      camYaw = player.yaw
      orbit = 0
      player.vx = 0
      player.vz = 0
      player.moveSpeed = 0
      player.turnRate = 0
    }

    const speed = i.fast ? 14.1 : 7.9

    const rawRight = (Number(i.right) - Number(i.left)) || (Math.abs(i.analogX) > 0.14 ? i.analogX : 0)
    const rawFwd = (Number(i.forward) - Number(i.back)) || (Math.abs(i.analogY) > 0.14 ? -i.analogY : 0)
    const rawLen = Math.hypot(rawRight, rawFwd)
    const mag = Math.min(1, rawLen)
    const normRight = rawLen > 1e-4 ? rawRight / rawLen : 0
    const normFwd = rawLen > 1e-4 ? rawFwd / rawLen : 0

    const cf = forward(freeCamYaw)
    const cr = { x: Math.cos(freeCamYaw), z: Math.sin(freeCamYaw) }
    const wishX = cf.x * normFwd + cr.x * normRight
    const wishZ = cf.z * normFwd + cr.z * normRight

    const targetVx = wishX * speed * mag
    const targetVz = wishZ * speed * mag
    const revDot = player.moveSpeed > 1 && mag > 0.05
      ? (player.vx * wishX + player.vz * wishZ) / player.moveSpeed
      : 1
    const accelRate = !player.grounded
      ? 3.2
      : mag > 0.05
      ? (revDot < -0.25 ? 14.5 : (i.fast ? 9.5 : 11.5))
      : 12.0
    const blendVel = Math.min(1, dt * accelRate)
    player.vx += (targetVx - player.vx) * blendVel
    player.vz += (targetVz - player.vz) * blendVel
    if (mag <= 0.05 && Math.hypot(player.vx, player.vz) < 0.06) {
      player.vx = 0
      player.vz = 0
    }

    if (mag > 0.05) {
      const targetYaw = Math.atan2(wishX, -wishZ)
      const diff = ((targetYaw - player.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      const turnStep = diff * Math.min(1, dt * (i.fast ? 10.5 : 12.5))
      player.yaw += turnStep
      player.turnRate = clamp(turnStep / Math.max(dt, 0.001), -8, 8)
      if (!mouseDown && touch.cameraPointer === null && rawFwd >= -0.05) {
        const camToPlayerDiff = ((player.yaw - freeCamYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI
        freeCamYaw += Math.sin(camToPlayerDiff) * Math.min(1, dt * 1.15) * mag
      }
    } else {
      player.turnRate *= Math.max(0, 1 - dt * 10)
    }

    const dx = player.vx * dt
    const dz = player.vz * dt
    const prevX = player.x
    const prevZ = player.z
    const wasGrounded = player.grounded

    const bounds = player.inside
      ? {
          minX: -7,
          maxX: 7,
          minZ: -5.9,
          maxZ: 5.9
        }
      : worldBounds

    const r = player.inside ? 0.45 : 0.65

    if (player.roofPad) {
      const pad = player.roofPad

      const nx = player.x + dx
      const nz = player.z + dz

      if (Math.abs(nx - pad.x) < 10.2 && Math.abs(nz - pad.z) < 11.2) {
        player.x = nx
        player.z = nz
      }

      integrateJump(player, dt, -25, pad.y)
    } else {
      const nx = player.x + dx
      const nz = player.z + dz

      const stairY = player.inside
        ? world.insideBaseY
        : world.groundHeightAt(nx, nz, player.y)

      if (
        !player.inside &&
        stairY > 0.3 &&
        world.watchtower &&
        Math.hypot(nx - world.watchtower.x, nz - world.watchtower.z) <=
          world.watchtower.outerRadius + 2.5
      ) {
        const wt = world.watchtower

        const radius = Math.hypot(nx - wt.x, nz - wt.z)

        const onDeck =
          player.y >= wt.topY - 1.5 && radius <= wt.outerRadius + 0.1

        const onRamp =
          radius >= wt.coreRadius - 0.1 && radius <= wt.outerRadius + 0.2

        if (onDeck || onRamp) {
          player.x = nx
          player.z = nz
        }
      } else {
        const result = sweptMove(
          player,
          dx,
          dz,
          r,
          world.getCollisionBoxes(player.inside),
          bounds
        )

        const onRiverBridge =
          (Math.abs(result.z + 180) <= 7.6 || Math.abs(result.z + 740) <= 7.6) &&
          result.x >= -1046 &&
          result.x <= -862
        if (
          player.inside ||
          player.y >= 3.2 ||
          onRiverBridge ||
          !world.waterBlocked(result.x, result.z)
        ) {
          player.x = result.x
          player.z = result.z
        }
      }

      const floorY = player.inside
        ? world.insideBaseY
        : world.groundHeightAt(player.x, player.z, player.y)

      integrateJump(player, dt, -25, floorY)
    }

    const movedX = player.x - prevX
    const movedZ = player.z - prevZ
    if (Math.abs(movedX - dx) > 0.02) player.vx *= 0.25
    if (Math.abs(movedZ - dz) > 0.02) player.vz *= 0.25
    const realSpeed = Math.hypot(movedX, movedZ) / Math.max(dt, 0.001)
    player.moveSpeed = realSpeed

    if (!wasGrounded && player.grounded) {
      player.landTimer = 0.22
    } else {
      player.landTimer = Math.max(0, player.landTimer - dt)
    }

    character.setPosition(player.x, player.y, player.z, player.yaw)

    character.animate(
      dt,
      clamp(realSpeed / 14.1, 0, 1),
      player.grounded,
      clock,
      {
        vy: player.vy,
        turnRate: player.turnRate,
        landAmount: player.landTimer / 0.22
      }
    )
  }
  lastSimX = player.x
  lastSimZ = player.z

  if (player.inside) {
    weather.rain.points.visible = false
    weather.snow.points.visible = false
  }

  world.setTimeOfDay(dayNight.hour, dayNight.night)

  fleet.setNightMode(lightsForced ? 1 : dayNight.night, player.ride)

  if (player.ride && player.ride.kind !== 'bicycle' && Math.abs(player.ride.velocity || 0) > 1) {
    fuelLevel = Math.max(24, fuelLevel - dt * 0.22)
  } else if (!player.ride) {
    fuelLevel = Math.min(100, fuelLevel + dt * 1.5)
  }
  const sprintingOnFoot = !player.ride && i.fast && player.moveSpeed > 9.5
  energyLevel = sprintingOnFoot ? Math.max(20, energyLevel - dt * 4.2) : Math.min(100, energyLevel + dt * 3.0)

  world.update(clock, dt)

  autosaveTimer += dt

  if (autosaveTimer > 10) {
    autosaveTimer = 0

    if (!player.inside && !player.roofPad) {
      saveProgress()
    }
  }
}

let camYaw = player.yaw
let camRange = zoom
let camAlt = 5.5
let camFocusY = 1.85

function renderCamera (dt) {
  const isAir = Boolean(
    player.ride &&
      (player.ride.kind === 'plane' || player.ride.kind === 'helicopter')
  )
  const targetYaw = player.ride ? player.yaw + orbit : freeCamYaw
  const yawDiff = ((targetYaw - camYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI
  const airRange = isAir
    ? Math.max(zoom * 2.1, (player.ride.length || 20) * 1.45, 30)
    : zoom
  const sprintCamPush = !player.ride ? clamp((player.moveSpeed - 7.9) * 0.14, 0, 1.1) : 0
  const uphillBias =
    player.ride && !isAir
      ? Math.max(0, player.ride.pitchAngle || 0) * 4.5
      : 0
  const targetFocusY = (isAir
    ? Math.max(3.2, (player.ride.length || 20) * 0.16)
    : player.ride?.batch1
    ? Math.max(2.6, player.ride.length * 0.14)
    : 1.85) + uphillBias
  const targetRange = player.inside
    ? Math.min(zoom, 8)
    : isAir
    ? airRange
    : player.ride?.batch1
    ? Math.max(zoom, player.ride.length * 0.88)
    : zoom + sprintCamPush
  const targetAlt = isAir
    ? Math.max(4.4, 3.8 + targetRange * Math.max(0.08, 0.36 + verticalAngle))
    : Math.max(1.45, 2.0 + targetRange * Math.max(0.04, 0.36 + verticalAngle))

  const k = Math.min(1, dt * 10)
  camYaw += yawDiff * k
  camRange += (targetRange - camRange) * k
  camAlt += (targetAlt - camAlt) * k
  camFocusY += (targetFocusY - camFocusY) * k

  const camX = player.x - Math.sin(camYaw) * camRange
  const camZ = player.z + Math.cos(camYaw) * camRange
  let camY = player.y + camAlt
  if (typeof world.groundHeightAt === 'function') {
    const groundUnderCam = world.groundHeightAt(camX, camZ, camY)
    camY = Math.max(camY, groundUnderCam + 2.4)
  }
  camera.position.set(camX, camY, camZ)
  camera.lookAt(player.x, player.y + camFocusY, player.z)
}

const map = $('minimap')
const ctx = map.getContext('2d')

function nearestRoadCoord (list, val) {
  let best = list[0]
  let bestD = Infinity
  for (const r of list) {
    const d = Math.abs(r - val)
    if (d < bestD) {
      bestD = d
      best = r
    }
  }
  return best
}

function inRestrictedRadarZone (x, z) {
  const inPalace =
    Math.abs(x - PALACE.x) < PALACE.outerHalf + 8 &&
    Math.abs(z - PALACE.z) < PALACE.outerHalf + 8
  const inAirfield = x > 255 && x < 635 && z > -655 && z < 255
  return inPalace || inAirfield
}

function computeGpsRoute (sx, sz, tx, tz) {
  const dist = Math.hypot(tx - sx, tz - sz)
  const flyingOrSailing =
    player.ride &&
    (player.ride.kind === 'plane' ||
      player.ride.kind === 'helicopter' ||
      player.ride.kind === 'boat')
  if (
    flyingOrSailing ||
    dist <= 38 ||
    inRestrictedRadarZone(sx, sz) ||
    inRestrictedRadarZone(tx, tz)
  ) {
    return [[sx, sz], [tx, tz]]
  }
  const rx1 = nearestRoadCoord(ROADS_X, sx)
  const rz1 = nearestRoadCoord(ROADS_Z, sz)
  const rx2 = nearestRoadCoord(ROADS_X, tx)
  const rz2 = nearestRoadCoord(ROADS_Z, tz)

  const cornerA = [rx1, rz2]
  const cornerB = [rx2, rz1]
  const aBlocked = inRestrictedRadarZone(cornerA[0], cornerA[1])
  const bBlocked = inRestrictedRadarZone(cornerB[0], cornerB[1])

  if (!aBlocked && (Math.abs(rx1 - sx) <= Math.abs(rz1 - sz) || bBlocked)) {
    return [[sx, sz], [rx1, sz], [rx1, rz2], [rx2, rz2], [tx, tz]]
  }
  if (!bBlocked) {
    return [[sx, sz], [sx, rz1], [rx2, rz1], [rx2, rz2], [tx, tz]]
  }
  return [[sx, sz], [tx, tz]]
}

function clampToRadarEdge (rx, ry, cx, cy, w, h, pad = 16) {
  const maxR = Math.min(w, h) * 0.5 - pad
  const d = Math.hypot(rx, ry)
  if (d <= maxR || d < 0.001) {
    return { x: cx + rx, y: cy + ry, clamped: false }
  }
  const s = maxR / d
  return { x: cx + rx * s, y: cy + ry * s, clamped: true }
}

function drawMap (dt = 1 / 60) {
  const w = map.width
  const h = map.height
  const cx = w * 0.5
  const cy = h * 0.5

  const targetRadius = !player.ride
    ? 240
    : player.ride.kind === 'plane' || player.ride.kind === 'helicopter'
    ? 360 +
      Math.min(
        280,
        Math.abs(player.ride.velocity || 0) * 2.2 + (player.ride.alt || 0) * 1.1
      )
    : 275 + Math.min(125, Math.abs(player.ride.velocity || 0) * 3.5)

  radarRadius += (targetRadius - radarRadius) * Math.min(1, dt * 6)

  const scale = (w * 0.5) / radarRadius
  const anchorX = player.inside && player.fromDoor ? player.fromDoor.x : player.x
  const anchorZ = player.inside && player.fromDoor ? player.fromDoor.z : player.z
  const viewYaw = player.ride ? player.yaw + orbit : camYaw
  const maxVis = radarRadius * 1.7

  // 1. Tactical dark radar backdrop
  ctx.fillStyle = '#132029'
  ctx.fillRect(0, 0, w, h)

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-viewYaw)
  ctx.scale(scale, scale)
  ctx.translate(-anchorX, -anchorZ)

  // Countryside & urban landmass
  ctx.fillStyle = '#162a22'
  ctx.fillRect(-MAP_HALF, -MAP_HALF, MAP_HALF * 2, MAP_HALF * 2)
  ctx.fillStyle = '#213a2f'
  ctx.fillRect(-860, -980, 1790, 1960)

  // Irrawaddy River, east bank & Yadanabon Suspension Bridge
  ctx.fillStyle = '#195775'
  ctx.fillRect(RIVER.minX, -MAP_HALF, RIVER.maxX - RIVER.minX, MAP_HALF * 2)
  ctx.fillStyle = '#3f6e78'
  ctx.fillRect(RIVER.maxX, -MAP_HALF, 7, MAP_HALF * 2)
  ctx.fillStyle = '#d15241'
  ctx.fillRect(RIVER.minX - 18, -187, 144, 14)

  // Asphalt roads (filtered to visible viewport for speed)
  ctx.fillStyle = '#2c3a44'
  for (const x of ROADS_X) {
    if (Math.abs(x - anchorX) > maxVis) continue
    ctx.fillRect(x - 6.5, -MAP_HALF + 20, 13, MAP_HALF * 2 - 40)
  }
  for (const z of ROADS_Z) {
    if (Math.abs(z - anchorZ) > maxVis) continue
    ctx.fillRect(-832, z - 6.5, MAP_HALF - 20 + 832, 13)
  }

  // Main avenue gold centerlines
  ctx.fillStyle = '#d49e35'
  for (let i = 0; i < ROADS_X.length; i += 4) {
    const x = ROADS_X[i]
    if (x <= -490 || x >= 610 || Math.abs(x - anchorX) > maxVis) continue
    ctx.fillRect(x - 0.8, -880, 1.6, 1760)
  }
  for (let i = 0; i < ROADS_Z.length; i += 4) {
    const z = ROADS_Z[i]
    if (z <= -480 || z >= 610 || Math.abs(z - anchorZ) > maxVis) continue
    ctx.fillRect(-820, z - 0.8, 1640, 1.6)
  }

  // Shan Yoma mountain contours, dirt village trail & winding two-way highway
  if (anchorX + maxVis >= 900) {
    ctx.fillStyle = '#1c382c'
    ctx.fillRect(932, -980, 368, 1700)
    ctx.fillStyle = '#26493a'
    ctx.fillRect(1020, -940, 270, 1500)
    ctx.fillStyle = '#36604d'
    ctx.beginPath()
    ctx.ellipse(1190, -760, 130, 210, 0.15, 0, Math.PI * 2)
    ctx.fill()

    if (DIRT_ROAD_SAMPLES.length >= 2) {
      ctx.strokeStyle = '#735a3c'
      ctx.lineWidth = 5.4
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(DIRT_ROAD_SAMPLES[0].x, DIRT_ROAD_SAMPLES[0].z)
      for (let i = 1; i < DIRT_ROAD_SAMPLES.length; i++) {
        ctx.lineTo(DIRT_ROAD_SAMPLES[i].x, DIRT_ROAD_SAMPLES[i].z)
      }
      ctx.stroke()
    }

    if (MAIN_ROAD_SAMPLES.length >= 2) {
      ctx.strokeStyle = '#33434e'
      ctx.lineWidth = 9.4
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(MAIN_ROAD_SAMPLES[0].x, MAIN_ROAD_SAMPLES[0].z)
      for (let i = 1; i < MAIN_ROAD_SAMPLES.length; i++) {
        ctx.lineTo(MAIN_ROAD_SAMPLES[i].x, MAIN_ROAD_SAMPLES[i].z)
      }
      ctx.stroke()

      ctx.strokeStyle = '#d49e35'
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
  }

  // Mandalay Hill massif & winding road on minimap
  if (anchorZ - maxVis <= -940) {
    ctx.fillStyle = '#1f3f2d'
    ctx.beginPath()
    ctx.ellipse(175, -1128, 155, 145, -0.18, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#315d43'
    ctx.beginPath()
    ctx.ellipse(206, -1222, 74, 58, 0, 0, Math.PI * 2)
    ctx.fill()
    if (HILL_ROAD_SAMPLES.length >= 2) {
      ctx.strokeStyle = '#33434e'
      ctx.lineWidth = 9.0
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(HILL_ROAD_SAMPLES[0].x, HILL_ROAD_SAMPLES[0].z)
      for (let i = 1; i < HILL_ROAD_SAMPLES.length; i++) {
        ctx.lineTo(HILL_ROAD_SAMPLES[i].x, HILL_ROAD_SAMPLES[i].z)
      }
      ctx.stroke()
      ctx.strokeStyle = '#d49e35'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
    ctx.fillStyle = '#d9b86c'
    ctx.fillRect(172, -1248, 68, 50)
  }

  // Royal Palace moat, inner lawn, walls & 4 gate bridges
  const dx = PALACE.x - PALACE.outerHalf
  const dz = PALACE.z - PALACE.outerHalf
  ctx.fillStyle = '#226b8c'
  ctx.fillRect(dx, dz, PALACE.outerHalf * 2, PALACE.outerHalf * 2)
  ctx.fillStyle = '#2f523a'
  ctx.fillRect(
    PALACE.x - PALACE.innerHalf,
    PALACE.z - PALACE.innerHalf,
    PALACE.innerHalf * 2,
    PALACE.innerHalf * 2
  )
  ctx.strokeStyle = '#c2614f'
  ctx.lineWidth = 4
  ctx.strokeRect(
    PALACE.x - PALACE.wallHalf,
    PALACE.z - PALACE.wallHalf,
    PALACE.wallHalf * 2,
    PALACE.wallHalf * 2
  )
  ctx.fillStyle = '#e7cf9d'
  for (const bridge of BRIDGES) {
    const len = bridge.axis === 'z' ? 14 : 42
    const dep = bridge.axis === 'z' ? 42 : 14
    ctx.fillRect(bridge.x - len / 2, bridge.z - dep / 2, len, dep)
  }

  // V10 Expanded Airport apron, runway & centerline
  const airport = world.airport
  ctx.fillStyle = '#23313b'
  ctx.fillRect(278, -600, 238, 800)
  ctx.fillStyle = '#151f26'
  ctx.fillRect(
    airport.x - airport.runwayWidth / 2,
    airport.z - airport.runwayLength / 2,
    airport.runwayWidth,
    airport.runwayLength
  )
  ctx.fillStyle = '#e6dec8'
  for (let rz = airport.z - 355; rz <= airport.z + 355; rz += 32) {
    ctx.fillRect(airport.x - 1.1, rz - 7, 2.2, 14)
  }

  // Nearby 3D Building Footprints (culled to radar range)
  for (const b of world.obstacles) {
    if (
      b.maxX < anchorX - maxVis ||
      b.minX > anchorX + maxVis ||
      b.maxZ < anchorZ - maxVis ||
      b.minZ > anchorZ + maxVis
    ) {
      continue
    }
    const bw = b.maxX - b.minX
    const bd = b.maxZ - b.minZ
    if (bw < 2 && bd < 2) continue
    ctx.fillStyle =
      (b.height || 10) > 36
        ? '#457b94'
        : (b.height || 10) > 14
        ? '#3f5463'
        : '#31424d'
    ctx.fillRect(b.minX, b.minZ, bw, bd)
    if ((b.height || 10) > 36) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)'
      ctx.lineWidth = 1.6
      ctx.strokeRect(b.minX, b.minZ, bw, bd)
    }
  }

  // Rooftop Helipad H markers
  for (const pad of ROOFTOPS) {
    ctx.fillStyle = '#f5c77a'
    ctx.beginPath()
    ctx.arc(pad.x, pad.z, 7.5, 0, Math.PI * 2)
    ctx.fill()
  }

  // Street-Snapped GTA GPS Routes (only when an active mission or map waypoint is set)
  const dest = mission ? mission.destination : null
  const wp = royalCityMap?.getWaypoint?.()

  const drawRoute = (pts, stroke, widthPx) => {
    if (pts.length < 2) return
    ctx.save()
    ctx.strokeStyle = stroke
    ctx.lineWidth = widthPx / scale
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
    ctx.stroke()
    ctx.restore()
  }

  if (wp) {
    const wpPts = computeGpsRoute(anchorX, anchorZ, wp.x, wp.z)
    drawRoute(wpPts, 'rgba(56, 189, 248, 0.35)', 5.5)
    drawRoute(wpPts, '#38bdf8', 2.4)
  }

  if (dest) {
    const destPts = computeGpsRoute(anchorX, anchorZ, dest.x, dest.z)
    drawRoute(destPts, 'rgba(255, 193, 74, 0.35)', 6.5)
    drawRoute(destPts, '#ffd166', 2.8)
  }

  // Live Moving City Traffic Blips
  for (const t of trafficV9.actors) {
    if (
      Math.abs(t.x - anchorX) > maxVis ||
      Math.abs(t.z - anchorZ) > maxVis
    ) {
      continue
    }
    ctx.save()
    ctx.translate(t.x, t.z)
    ctx.rotate(t.yaw || 0)
    ctx.fillStyle = '#94a3b8'
    ctx.fillRect(-1.8, -3.0, 3.6, 6.0)
    ctx.restore()
  }

  // Fleet Aircraft, Boats & Parked Vehicles
  for (const v of fleet.vehicles) {
    if (v === player.ride) continue
    if (v.kind === 'plane' || v.kind === 'helicopter') {
      if (
        Math.abs(v.x - anchorX) > maxVis ||
        Math.abs(v.z - anchorZ) > maxVis
      ) {
        continue
      }
      ctx.save()
      ctx.translate(v.x, v.z)
      ctx.rotate(v.yaw || 0)
      ctx.fillStyle = v.kind === 'plane' ? '#38bdf8' : '#7dd3fc'
      ctx.beginPath()
      ctx.moveTo(0, -6.5)
      ctx.lineTo(5.5, 4)
      ctx.lineTo(0, 1.5)
      ctx.lineTo(-5.5, 4)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    } else if (v.kind === 'boat') {
      if (
        Math.abs(v.x - anchorX) > maxVis ||
        Math.abs(v.z - anchorZ) > maxVis
      ) {
        continue
      }
      ctx.fillStyle = '#6ee7b7'
      ctx.fillRect(v.x - 3.5, v.z - 5, 7, 10)
    } else {
      if (
        Math.abs(v.x - anchorX) > maxVis ||
        Math.abs(v.z - anchorZ) > maxVis
      ) {
        continue
      }
      ctx.fillStyle = '#e2e8f0'
      ctx.fillRect(v.x - 2, v.z - 2, 4, 4)
    }
  }

  ctx.restore()

  // 2. Screen-space Radar Overlays (FOV Cone, Clamped Targets, Player Chevron, North Compass)
  const worldToLocal = (wx, wz) => {
    const rx0 = (wx - anchorX) * scale
    const rz0 = (wz - anchorZ) * scale
    const cos = Math.cos(-viewYaw)
    const sin = Math.sin(-viewYaw)
    return {
      rx: rx0 * cos - rz0 * sin,
      ry: rx0 * sin + rz0 * cos
    }
  }

  // Forward Camera FOV Cone
  const coneGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.42)
  coneGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)')
  coneGrad.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = coneGrad
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.arc(cx, cy, w * 0.42, -Math.PI / 2 - 0.46, -Math.PI / 2 + 0.46)
  ctx.closePath()
  ctx.fill()

  // Subtle range ring around player
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(cx, cy, w * 0.28, 0, Math.PI * 2)
  ctx.stroke()

  // Landmark Perimeter Icons (Airport & Palace)
  const airportLocal = worldToLocal(airport.x, airport.z)
  const airportPos = clampToRadarEdge(
    airportLocal.rx,
    airportLocal.ry,
    cx,
    cy,
    w,
    h,
    18
  )
  if (airportPos.clamped) {
    ctx.fillStyle = '#0f2230'
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(airportPos.x, airportPos.y, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('✈', airportPos.x, airportPos.y + 0.5)
  }

  const palaceLocal = worldToLocal(PALACE.x, PALACE.z)
  const palacePos = clampToRadarEdge(
    palaceLocal.rx,
    palaceLocal.ry,
    cx,
    cy,
    w,
    h,
    18
  )
  if (palacePos.clamped) {
    ctx.fillStyle = '#1f1a12'
    ctx.strokeStyle = '#f5c77a'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(palacePos.x, palacePos.y, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#f5c77a'
    ctx.font = 'bold 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('♛', palacePos.x, palacePos.y + 0.5)
  }

  // Custom Waypoint Marker (Edge-Clamped)
  if (wp) {
    const wpLocal = worldToLocal(wp.x, wp.z)
    const wpPos = clampToRadarEdge(wpLocal.rx, wpLocal.ry, cx, cy, w, h, 17)
    ctx.save()
    ctx.translate(wpPos.x, wpPos.y)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = '#38bdf8'
    ctx.strokeStyle = '#0c1c26'
    ctx.lineWidth = 2
    ctx.fillRect(-5.5, -5.5, 11, 11)
    ctx.strokeRect(-5.5, -5.5, 11, 11)
    ctx.restore()
  }

  // Active Mission Marker (only when a delivery job is active)
  if (dest) {
    const destLocal = worldToLocal(dest.x, dest.z)
    const destPos = clampToRadarEdge(destLocal.rx, destLocal.ry, cx, cy, w, h, 17)
    ctx.save()
    ctx.translate(destPos.x, destPos.y)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = '#ffa955'
    ctx.strokeStyle = '#132029'
    ctx.lineWidth = 2.2
    ctx.fillRect(-6, -6, 12, 12)
    ctx.strokeRect(-6, -6, 12, 12)
    ctx.restore()
  }

  // Center Player Point & Direction Chevron
  const isAir =
    player.ride &&
    (player.ride.kind === 'plane' || player.ride.kind === 'helicopter')
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(player.yaw - viewYaw)
  ctx.fillStyle = isAir ? '#ffffff' : '#f5b816'
  ctx.strokeStyle = isAir ? '#0f172a' : '#0e1b24'
  ctx.lineWidth = 2.6
  ctx.beginPath()
  if (isAir) {
    ctx.moveTo(0, -10)
    ctx.lineTo(3, -3)
    ctx.lineTo(10, 2)
    ctx.lineTo(10, 4.5)
    ctx.lineTo(3, 2.5)
    ctx.lineTo(2, 8)
    ctx.lineTo(5, 10)
    ctx.lineTo(0, 9)
    ctx.lineTo(-5, 10)
    ctx.lineTo(-2, 8)
    ctx.lineTo(-3, 2.5)
    ctx.lineTo(-10, 4.5)
    ctx.lineTo(-10, 2)
    ctx.lineTo(-3, -3)
  } else {
    ctx.moveTo(0, -12)
    ctx.lineTo(8.5, 9)
    ctx.lineTo(0, 4.5)
    ctx.lineTo(-8.5, 9)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  // Rotating Cardinal Compass Badges (N, E, S, W) pinned to radar edge
  const compassDirs = [
    ['N', -Math.sin(viewYaw), -Math.cos(viewYaw), true],
    ['E', Math.cos(viewYaw), -Math.sin(viewYaw), false],
    ['S', Math.sin(viewYaw), Math.cos(viewYaw), false],
    ['W', -Math.cos(viewYaw), Math.sin(viewYaw), false]
  ]
  for (const [label, dx, dy, isNorth] of compassDirs) {
    const cPos = clampToRadarEdge(dx * w, dy * h, cx, cy, w, h, 14)
    ctx.fillStyle = isNorth ? '#0e1922' : 'rgba(14, 25, 34, 0.78)'
    ctx.strokeStyle = isNorth ? '#f5c77a' : 'rgba(255, 255, 255, 0.25)'
    ctx.lineWidth = isNorth ? 1.8 : 1.1
    ctx.beginPath()
    ctx.arc(cPos.x, cPos.y, isNorth ? 10.5 : 8.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = isNorth ? '#f5c77a' : '#cbd5e1'
    ctx.font = `${isNorth ? '900 11px' : '700 9px'} system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cPos.x, cPos.y + 0.5)
  }
}

function hud () {
  const destination = mission ? mission.destination : world.depot

  const meters = Math.round(distance2(player, destination))

  $('coins').textContent = Math.floor(data.coins).toLocaleString('en-US')

  $('jobs').textContent = data.jobs

  $('objective').textContent = mission
    ? `Deliver to ${destination.name}`
    : 'Pick up a delivery'

  $('objectiveDetail').textContent = player.inside
    ? 'Head outside to continue your mission'
    : `${destination.name} · ${meters}m away${
        mission ? ` · +${mission.reward} coins` : ''
      }`

  $('meters').textContent = `${meters}m`

  $('questProgress').style.width = `${clamp(100 - meters / 3, 6, 100)}%`

  $('stateLabel').textContent = player.inside
    ? 'INSIDE BUILDING'
    : player.ride
    ? player.ride.name.toUpperCase()
    : 'EXPLORING'

  $('stateDetail').textContent = player.inside
    ? world.getInteriorLabel()
    : player.ride
    ? (player.ride.kind === 'plane'
        ? `${vehicleSpeedMph(player.ride).toFixed(1)} mph · ALT ${gameAltitudeKm(player.ride.alt).toFixed(2)} km · GEAR ${(player.ride.alt || 0) >= FLIGHT_RULES.gearAltitude ? 'UP' : 'DOWN'} · ${player.ride.flightPhase || 'GROUND'}` // ML_V1062_PLANE_SPEED
        : player.ride.kind === 'helicopter'
        ? `${vehicleSpeedMph(player.ride).toFixed(1)} mph · ALT ${gameAltitudeKm(player.ride.alt).toFixed(2)} km · ${player.ride.onPad || (player.ride.alt || 0) <= 0.3 ? 'LANDED' : 'FLIGHT'}`
        : `${vehicleSpeedMph(player.ride).toFixed(1)} mph · STOP TO EXIT`)
    : `WALK · RUN · JUMP · ${character.avatarName.toUpperCase()}`

  const nearShanSummit =
    Math.hypot(
      player.x - SHAN_YOMA_CONFIG.landmarks.summitViewpoint.x,
      player.z - SHAN_YOMA_CONFIG.landmarks.summitViewpoint.z
    ) < 42
  const nearShanTeaShop =
    Math.hypot(
      player.x - SHAN_YOMA_CONFIG.landmarks.teaShop.x,
      player.z - SHAN_YOMA_CONFIG.landmarks.teaShop.z
    ) < 30
  const nearShanVillage =
    Math.hypot(
      player.x - SHAN_YOMA_CONFIG.landmarks.village.x,
      player.z - SHAN_YOMA_CONFIG.landmarks.village.z
    ) < 62
  const inShanMountains =
    player.x >= 928 && player.z >= -980 && player.z <= 720
  const nearHillBalcony =
    Math.hypot(
      player.x - MANDALAY_HILL_CONFIG.landmarks.balcony.x,
      player.z - MANDALAY_HILL_CONFIG.landmarks.balcony.z
    ) < 18
  const nearHillTurnout =
    Math.hypot(
      player.x - MANDALAY_HILL_CONFIG.landmarks.turnout.x,
      player.z - MANDALAY_HILL_CONFIG.landmarks.turnout.z
    ) < 22
  const nearOverlook =
    player.x >= MANDALAY_HILL_CONFIG.bounds.minX &&
    player.x <= MANDALAY_HILL_CONFIG.bounds.maxX &&
    player.z >= MANDALAY_HILL_CONFIG.bounds.minZ &&
    player.z <= MANDALAY_HILL_CONFIG.bounds.maxZ
  const nearBridge =
    player.x < RIVER.maxX + 40 &&
    (Math.abs(player.z + 180) < 85 || Math.abs(player.z + 740) < 40)
  const inPalace =
    Math.abs(player.x - PALACE.x) < 215 && Math.abs(player.z - PALACE.z) < 215
  const inAirport =
    player.x > 255 && player.x < 635 && player.z > -655 && player.z < 255

  $('location').textContent = player.inside
    ? world.getInteriorLabel()
    : nearShanSummit
    ? 'Shan Yoma Summit Viewpoint'
    : nearShanTeaShop
    ? 'Shan Yoma Tea Shop'
    : nearShanVillage
    ? 'Shan Valley Village'
    : inShanMountains
    ? 'Shan Yoma Mountain Pass'
    : nearHillBalcony
    ? 'Mandalay Hill Panoramic Viewpoint'
    : nearOverlook
    ? (player.y >= 56
        ? 'Mandalay Hill Summit Pagoda'
        : player.y >= 42
        ? 'Mandalay Hill Summit Parking'
        : nearHillTurnout
        ? 'Mandalay Hill Scenic Turnout'
        : 'Mandalay Hill Road')
    : nearBridge
    ? 'Yadanabon Irrawaddy Bridge'
    : player.x < RIVER.maxX + 30
    ? 'Ayeyarwady Riverside'
    : inPalace
    ? 'Mandalay Royal Palace'
    : inAirport
    ? 'Mandalay International Airport'
    : Math.abs(player.x) > 220 || Math.abs(player.z) > 220
    ? 'Mandalay Outer District'
    : 'Downtown Mandalay'

  const watermarkEl = $('locationWatermark')
  const bottomDestIconEl = $('bottomDestIcon')
  if (watermarkEl) {
    watermarkEl.textContent = inAirport ? 'Downtown Mandalay' : 'Mandalay Airport'
  }
  if (bottomDestIconEl) {
    bottomDestIconEl.textContent = inAirport ? '📍' : '✈'
  }

  $('gameTime').textContent = formatClock(dayNight.time)

  const phaseRaw = String(dayNight.phase || 'Daytime')
  const phasePretty = phaseRaw.toUpperCase() === 'DAYLIGHT'
    ? 'Daytime'
    : phaseRaw.charAt(0).toUpperCase() + phaseRaw.slice(1).toLowerCase()
  $('gamePhase').textContent = phasePretty

  $('weatherStatus').textContent = weather.label
  const weatherIconEl = $('weatherIcon')
  const weatherTempEl = $('weatherTemp')
  if (weatherIconEl && weatherTempEl) {
    if (weather.kind === 'storm') {
      weatherIconEl.textContent = '⛈️'
      weatherTempEl.textContent = '24°C'
    } else if (weather.kind === 'rain') {
      weatherIconEl.textContent = '🌧️'
      weatherTempEl.textContent = '25°C'
    } else if (weather.kind === 'snow') {
      weatherIconEl.textContent = '❄️'
      weatherTempEl.textContent = '2°C'
    } else if (dayNight.night > 0.45) {
      weatherIconEl.textContent = '🌙'
      weatherTempEl.textContent = '23°C'
    } else if (dayNight.hour >= 11 && dayNight.hour <= 15) {
      weatherIconEl.textContent = '☀️'
      weatherTempEl.textContent = '31°C'
    } else {
      weatherIconEl.textContent = '⛅'
      weatherTempEl.textContent = '28°C'
    }
  }

  const energyEl = $('energyBarFill')
  if (energyEl) energyEl.style.width = `${Math.round(energyLevel)}%`
  const fuelEl = $('fuelBarFill')
  if (fuelEl) fuelEl.style.width = `${Math.round(fuelLevel)}%`

  let hint = 'Find a vehicle or doorway · E / INTERACT'

  if (player.roofPad) {
    hint = 'E re-board helicopter · R return to street'
  } else if (player.inside) {
    hint = world.nearStairs(player)
      ? `E up · Q down · Floor ${world.interiorFloor + 1}/${
          world.maxInteriorFloors
        }`
      : 'Find the door to exit / stairs to change floors'
  } else if (player.ride) {
    hint = (player.ride.kind === 'plane' || player.ride.kind === 'helicopter') &&
      player.ride.alt > 1 &&
      !player.ride.onPad
      ? 'Land aircraft before exiting (Shift to descend)'
      : isVehicleStopped(player.ride)
      ? 'E / INTERACT to exit vehicle'
      : `Moving ${vehicleSpeedMph(player.ride).toFixed(1)} mph · STOP before exit`
  } else if (trafficV9.nearest(player, 8.5)) {
    hint = `E to drive ${trafficV9.nearest(player, 8.5).name}`
  } else if (world.getNearDoor(player)) {
    hint = `E to enter ${world.getNearDoor(player).name}`
  } else {
    const nearBoardable = aircraftV10.nearestBoardable(player, fleet.nearest(player, 6.5))
    if (nearBoardable) {
      hint = `E to ride ${nearBoardable.name}`
    }
  }

  if (nearPlot()) {
    hint = data.ownPlot
      ? data.house
        ? 'T plant tree (house already built)'
        : 'H build house for 220 coins'
      : 'B buy land for 120 coins'
  }

  if (!mission && nearPoint(world.depot, 14)) {
    hint = 'F / DELIVERY to pick up parcel'
  }

  if (mission && nearPoint(mission.destination, 14)) {
    hint = 'F / DELIVERY to complete job'
  }

  $('interaction').textContent = hint
  const radarScaleEl = $('radarScale')
  if (radarScaleEl) radarScaleEl.textContent = `● ${Math.round(radarRadius)}M`
  const radarDistEl = $('radarDist')
  if (radarDistEl) {
    const ang = Math.atan2(destination.x - player.x, -(destination.z - player.z))
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    const dir = dirs[Math.round(((ang * 180) / Math.PI + 360) % 360 / 45) % 8]
    radarDistEl.textContent = `${meters}m ${dir}`
  }
}

function updateSpeedoHud () {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  const headingDeg = (((player.yaw * 180) / Math.PI) % 360 + 360) % 360
  const headingDir = dirs[Math.round(headingDeg / 45) % 8]
  const dirEl = $('minimapDir')
  if (dirEl) dirEl.textContent = headingDir
  const areaEl = $('minimapArea')
  if (areaEl) areaEl.textContent = $('location')?.textContent || 'Downtown Mandalay'

  const hasRide = Boolean(player.ride)
  $('vehicleHud')?.classList.toggle('hidden', !hasRide)
  document.querySelector('.v3FuelPill')?.classList.add('hidden')
  if (!hasRide) {
    $('groundHudCluster')?.classList.add('hidden')
    $('flightHudCluster')?.classList.add('hidden')
    $('hudAltitudePill')?.classList.add('hidden')
    return
  }

  const speedEl = $('hudSpeedValue')
  const unitEl = $('hudSpeedUnit')
  const gearEl = $('hudGearValue')
  const needleEl = $('speedNeedle')

  const isAir = player.ride.kind === 'plane' || player.ride.kind === 'helicopter'
  $('groundHudCluster')?.classList.toggle('hidden', isAir)
  $('flightHudCluster')?.classList.toggle('hidden', !isAir)

  const altPill = $('hudAltitudePill')
  if (altPill) {
    altPill.classList.toggle('hidden', !isAir)
    if (isAir) {
      const altMeters = Math.max(0, Math.round(player.ride.alt || 0))
      const altKm = gameAltitudeKm(player.ride.alt || 0).toFixed(2)
      const kmEl = $('hudAltKm')
      const mEl = $('hudAltMeters')
      if (kmEl) kmEl.textContent = `${altKm} KM`
      if (mEl) mEl.textContent = `(${altMeters}m)`
    }
  }

  if (isAir) {
    const airSpeedVal = Math.round(vehicleSpeedMph(player.ride))
    const altMetersDisplay = Math.max(0, Math.round(gameAltitudeKm(player.ride.alt || 0) * 1000))
    const fuelPct = Math.round(fuelLevel)
    const fSpdEl = $('flightSpeedValue')
    const fUnitEl = $('flightSpeedUnit')
    const fAltEl = $('flightAltValue')
    const fFuelPctEl = $('flightFuelPct')
    const fFuelFillEl = $('flightFuelFill')
    const horizonEl = $('flightHorizonDisc')
    if (fSpdEl) fSpdEl.textContent = String(airSpeedVal)
    if (fUnitEl) fUnitEl.textContent = 'km/h'
    if (fAltEl) fAltEl.textContent = String(altMetersDisplay)
    if (fFuelPctEl) fFuelPctEl.textContent = `${fuelPct}%`
    if (fFuelFillEl) fFuelFillEl.style.width = `${fuelPct}%`
    if (horizonEl) {
      const rollDeg = clamp(((player.ride.rollAngle || 0) * 180) / Math.PI, -42, 42)
      const pitchPx = clamp(((player.ride.pitchAngle || 0) * 180) / Math.PI * 1.1, -22, 22)
      horizonEl.style.transform = `translateY(${pitchPx.toFixed(1)}px) rotate(${(-rollDeg).toFixed(1)}deg)`
    }
  }

  const val = isAir
    ? Math.round(vehicleSpeedMph(player.ride))
    : Math.round(Math.abs(player.ride.velocity || 0) * 3.6)
  const scaleMax = isAir ? 350 : 120

  if (speedEl) speedEl.textContent = String(val)
  if (unitEl) unitEl.textContent = isAir ? 'm/h' : 'km/h'
  if (needleEl) {
    const deg = -78 + clamp(val / scaleMax, 0, 1) * 156
    needleEl.setAttribute('transform', `rotate(${deg.toFixed(1)} 90 86)`)
  }
  if (gearEl) {
    let gear = 'N'
    if (isAir) {
      gear = (player.ride.alt || 0) > 0.2 ? 'F' : val > 1 ? '1' : 'N'
    } else if ((player.ride.velocity || 0) < -0.35) {
      gear = 'R'
    } else if (val >= 1) {
      gear = val < 30 ? '1' : val < 55 ? '2' : val < 80 ? '3' : val < 102 ? '4' : '5'
    }
    gearEl.textContent = gear
  }
}

function frame (now) {
  requestAnimationFrame(frame)

  const dt = clamp((now - lastTime) / 1000 || 1 / 60, 0.001, 0.045)

  lastTime = now

  if (playing && !paused) {
    simulate(dt)
  } else {
    clock += dt * 0.12
  }

  renderCamera(dt)
  renderer.render(scene, camera)
  drawMap(dt)
  updateSpeedoHud()

  if (++frames % 8 === 0) {
    hud()
  }

  if (toastTime > 0) {
    toastTime -= dt

    if (toastTime <= 0) {
      $('toast')?.classList.remove('show')
    }
  }
}

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight

  camera.updateProjectionMatrix()

  renderer.setSize(innerWidth, innerHeight)
})

character.setPosition(player.x, 0, player.z, player.yaw)

world.setTimeOfDay(dayNight.hour, dayNight.night)

fleet.setNightMode(dayNight.night, null)

hud()
updateSpeedoHud()
drawMap(1 / 60)
requestAnimationFrame(frame)
