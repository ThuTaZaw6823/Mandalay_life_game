import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  helicopterVisual,
  bicycleVisual,
  planeVisual,
  planeVariant
} from './vehicles.js'
import { buildV10AircraftModel } from './aircraft-models.js'
import { buildCarDesignById, CAR_DESIGN_CATALOG } from './v91-car-models.js'
import { buildHumanAvatar, AVATARS } from './character.js'
import { buildModernVilla } from './world.js'
import { makeRiverBoat } from './riverboats.js'

const BASE_CATALOG = [
  ...CAR_DESIGN_CATALOG.map(c => [`car_${c.id}`, c.label]),
  ['motorbike', 'Custom Cruiser Motorbike'],
  ['bicycle', 'Mountain Bike (MTB)'],
  ['airliner', 'Mandalay Skyline Airliner (A1)'],
  ['jet', 'Mandalay Executive Business Jet (A2)'],
  ['twin', 'Mandalay Regional Turboprop (A3)'],
  ['cargo', 'Irrawaddy Heavy Cargo C-17 (A4)'],
  ['trainer', 'Mandalay Light Trainer (A5)'],
  ['evtol', 'Mandalay Electric eVTOL (H1)'],
  ['rescue_heli', 'Mandalay Rescue Helicopter (H2)'],
  ['helicopter', 'Mandalay Police Helicopter (H3)'],
  ['blackhawk', 'Royal Utility Transport Black Hawk (H4)'],
  ['vip_heli', 'Mandalay Executive VIP Helicopter (H5)'],
  ['ferry', 'River Passenger Ferry'],
  ['cargo_boat', 'River Cargo Barge'],
  ['fishing', 'Fishing Boat'],
  ['villa_0', 'Modern Green-Roof Villa'],
  ['villa_1', 'Luxury Terracotta Villa'],
  ['villa_2', 'Contemporary Balcony Villa'],
  ...AVATARS.map((a, i) => [`avatar_${i}`, a.label])
]
const catalog = BASE_CATALOG.map(([id, label], i) => [
  id,
  `${String(i + 1).padStart(2, '0')} · ${label}`
])

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.45
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x243847)

const camera = new THREE.PerspectiveCamera(
  46,
  innerWidth / innerHeight,
  0.05,
  300
)
const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.enablePan = false
controls.autoRotate = true
controls.autoRotateSpeed = 1.4

scene.add(new THREE.HemisphereLight(0xe0f7ff, 0x45554b, 2.2))
const light = new THREE.DirectionalLight(0xffe9ca, 3.4)
light.position.set(-6, 13, 10)
light.castShadow = true
light.shadow.mapSize.set(1024, 1024)
light.shadow.camera.left = -16
light.shadow.camera.right = 16
light.shadow.camera.top = 16
light.shadow.camera.bottom = -16
scene.add(light)

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(20, 64),
  new THREE.MeshStandardMaterial({ color: 0x344e55, roughness: 0.9 })
)
floor.rotation.x = -Math.PI / 2
floor.position.y = -0.035
floor.receiveShadow = true
scene.add(floor)

const selector = document.getElementById('modelSelect')
for (let i = 0; i < catalog.length; i++) {
  const op = document.createElement('option')
  op.value = i
  op.textContent = catalog[i][1]
  selector.append(op)
}

let current = null,
  rotor = null,
  tailRotor = null,
  props = [],
  fans = [],
  wheels = [],
  index = 0

function fitCameraTo (obj) {
  const box = new THREE.Box3().setFromObject(obj)
  const center = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  const radius = Math.max(size.x, size.y, size.z)
  const target = new THREE.Vector3(center.x, Math.max(0.2, center.y), center.z)
  controls.target.copy(target)
  camera.position.set(
    target.x + radius * 0.9,
    target.y + radius * 0.46,
    target.z - radius * 1.42
  )
  camera.near = 0.03
  camera.far = 300
  camera.updateProjectionMatrix()
  controls.minDistance = Math.max(0.9, radius * 0.7)
  controls.maxDistance = Math.max(12, radius * 7)
  controls.update()
}

function show (n) {
  index = (n + catalog.length) % catalog.length
  selector.value = index
  const [id, label] = catalog[index]
  document.getElementById('error').style.display = 'none'
  rotor = null
  tailRotor = null
  props = []
  fans = []
  wheels = []

  if (current) scene.remove(current)
  const holder = new THREE.Group()
  scene.add(holder)

  if (id.startsWith('car_')) {
    const res = buildCarDesignById(id.slice(4), holder, false)
    wheels.push(...res.wheelSpinners)
  } else if (id === 'motorbike') bicycleVisual(holder, true, 0x1e293b)
  else if (id === 'bicycle') bicycleVisual(holder, false, 0x38bdf8)
  else if (id === 'airliner') buildV10AircraftModel('A1', holder)
  else if (id === 'trainer') props.push(planeVisual(holder).prop)
  else if (id === 'twin' || id === 'jet' || id === 'cargo')
    props.push(...planeVariant(holder, id).propellers)
  else if (id === 'evtol') buildV10AircraftModel('H1', holder)
  else if (id === 'rescue_heli' || id === 'helicopter' || id === 'blackhawk' || id === 'vip_heli') {
    const modelId = id === 'rescue_heli' ? 'H2' : id === 'blackhawk' ? 'H4' : id === 'vip_heli' ? 'H5' : 'H3'
    const res = buildV10AircraftModel(modelId, holder)
    rotor = res.rotor
    tailRotor = res.tail
  } else if (id.startsWith('villa_')) {
    buildModernVilla(holder, Number(id.split('_')[1]))
  } else if (id.startsWith('avatar_')) {
    buildHumanAvatar(holder, AVATARS[Number(id.split('_')[1])])
  } else {
    makeRiverBoat(holder, id === 'cargo_boat' ? 'cargo' : id)
  }

  holder.traverse(obj => {
    if (obj.name?.startsWith('fan_')) fans.push(obj)
  })

  current = holder
  fitCameraTo(current)
  document.getElementById('modelName').textContent =
    label + ' · Mandalay Life V11.6 3D Asset'
}

document.getElementById('prev').onclick = () => show(index - 1)
document.getElementById('next').onclick = () => show(index + 1)
selector.onchange = () => show(Number(selector.value))
controls.addEventListener('start', () => {
  controls.autoRotate = false
})
window.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') show(index - 1)
  if (e.key === 'ArrowRight') show(index + 1)
})
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

let last = performance.now()
function frame (now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  if (rotor) rotor.rotation.y += dt * 14
  if (tailRotor) tailRotor.rotation.x += dt * 20
  for (const p of props) if (p) p.rotation.z += dt * 18
  for (const f of fans) f.rotation.y += dt * 18
  for (const w of wheels) w.rotation.x -= dt * 2.4
  controls.update()
  renderer.render(scene, camera)
}
show(0)
frame(last)
