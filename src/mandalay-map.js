/**
 * Mandalay Life — Creative Royal City Map
 * Three.js landmarks + interactive in-game world map.
 * Written for the existing V7 project (Three.js / Vite).
 * The geography is intentionally stylized, not a survey or GPS map.
 */
import * as THREE from 'three'
import { MAP_HALF, ROADS_X, ROADS_Z, RIVER } from './world.js'
import { PALACE, BRIDGES, ROOFTOPS } from './v5layout.js'
import { SHAN_YOMA_CONFIG, MAIN_ROAD_SAMPLES, DIRT_ROAD_SAMPLES } from './shan-yoma/index.js'
import { MANDALAY_HILL_CONFIG, HILL_ROAD_SAMPLES, HILL_PLAZAS } from './mandalay-hill/index.js'

function createLandmarks (scene, world) {
  const root = new THREE.Group()
  root.name = 'Mandalay Cultural Landmarks'
  ;(world?.city || scene).add(root)
  const materials = new Map()
  const material = hex => {
    if (!materials.has(hex)) materials.set(hex, new THREE.MeshStandardMaterial({
      color: hex, roughness: 0.78, metalness: hex === 0xe6b753 ? 0.24 : 0.02
    }))
    return materials.get(hex)
  }
  function block (parent, hex, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material(hex))
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  function cylinder (parent, hex, x, y, z, top, bottom, height, sides = 12) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, sides), material(hex))
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  function stupa (x, z, scale = 1, baseY = 0) {
    const g = new THREE.Group()
    g.position.set(x, baseY, z)
    g.scale.setScalar(scale)
    root.add(g)
    block(g, 0xd8c9a5, 0, 0.6, 0, 25, 1.2, 25)
    for (let i = 0; i < 3; i++) {
      block(g, 0xf2e3ba, 0, 1.6 + i * 1.4, 0, 20 - i * 4, 1.4, 20 - i * 4)
    }
    cylinder(g, 0xe6b753, 0, 7, 0, 6, 8.3, 4, 16)
    cylinder(g, 0xf9d277, 0, 11, 0, 3.7, 5.6, 4.5, 16)
    cylinder(g, 0xe6b753, 0, 15, 0, 1.8, 3.5, 5.0, 12)
    cylinder(g, 0xffdc86, 0, 20, 0, 0, 1.6, 6, 12)
    for (const [px, pz] of [[-9,-9],[9,-9],[-9,9],[9,9]]) {
      cylinder(g, 0xe4b85d, px, 2.7, pz, 0, 1.25, 5.3, 8)
    }
    return g
  }
  // Kuthodaw-inspired pagoda (white stupa shrines courtyard within x:[389..431], clear of x=378 & x=444 roads) and Royal Teak Monastery north of the palace.
  const kCx = 410
  const kCz = -1094
  block(root, 0xf2ece0, kCx, 0.25, kCz, 42, 0.5, 62)
  block(root, 0xf5f0e6, kCx, 1.35, kCz - 30.6, 42, 1.7, 0.75)
  block(root, 0xf5f0e6, kCx, 1.35, kCz + 30.6, 42, 1.7, 0.75)
  block(root, 0xf5f0e6, kCx - 20.6, 1.35, kCz, 0.75, 1.7, 62)
  block(root, 0xf5f0e6, kCx + 20.6, 1.35, kCz, 0.75, 1.7, 62)
  for (const gz of [kCz - 30.8, kCz + 30.8]) {
    block(root, 0xb03e32, kCx, 2.7, gz, 5.4, 2.4, 1.4)
    cylinder(root, 0xe6b753, kCx, 4.9, gz, 0, 1.8, 2.4, 8)
  }
  const shrinePositions = []
  for (let gx = kCx - 17; gx <= kCx + 17; gx += 4.25) {
    for (let gz = kCz - 27; gz <= kCz + 27; gz += 4.5) {
      if (Math.abs(gx - kCx) < 13.5 && Math.abs(gz - kCz) < 13.5) continue
      shrinePositions.push([gx, gz])
    }
  }
  if (shrinePositions.length) {
    const baseGeo = new THREE.BoxGeometry(2.1, 1.9, 2.1)
    const spireGeo = new THREE.ConeGeometry(0.85, 2.4, 8)
    const finGeo = new THREE.ConeGeometry(0.32, 0.8, 6)
    const whiteInst = new THREE.InstancedMesh(baseGeo, material(0xf7f3eb), shrinePositions.length)
    const spireInst = new THREE.InstancedMesh(spireGeo, material(0xf7f3eb), shrinePositions.length)
    const finInst = new THREE.InstancedMesh(finGeo, material(0xe6b753), shrinePositions.length)
    const dm = new THREE.Matrix4()
    const dv = new THREE.Vector3()
    const dq = new THREE.Quaternion()
    const ds = new THREE.Vector3(1, 1, 1)
    shrinePositions.forEach(([sx, sz], idx) => {
      dv.set(sx, 1.25, sz); dm.compose(dv, dq, ds); whiteInst.setMatrixAt(idx, dm)
      dv.set(sx, 3.25, sz); dm.compose(dv, dq, ds); spireInst.setMatrixAt(idx, dm)
      dv.set(sx, 4.75, sz); dm.compose(dv, dq, ds); finInst.setMatrixAt(idx, dm)
    })
    whiteInst.instanceMatrix.needsUpdate = spireInst.instanceMatrix.needsUpdate = finInst.instanceMatrix.needsUpdate = true
    whiteInst.castShadow = spireInst.castShadow = true
    root.add(whiteInst, spireInst, finInst)
  }
  stupa(kCx, kCz, 0.84, 0.45)
  if (typeof world.addObstacle === 'function') world.addObstacle(kCx, kCz, 24, 24, 1, 26)

  const monastery = new THREE.Group()
  monastery.position.set(283, 0, -1090)
  root.add(monastery)
  block(monastery, 0xf0e7d5, 0, 0.16, 0, 56, 0.32, 37)
  block(monastery, 0xc2ac84, 0, 0.65, 0, 54, 1.1, 35)
  for (const x of [-20,-7,7,20]) for (const z of [-11,11]) {
    block(monastery, 0x704c36, x, 5.5, z, 2.4, 9.2, 2.4)
  }
  block(monastery, 0x794a33, 0, 10, 0, 53, 2.2, 32)
  for (let i = 0; i < 3; i++) {
    const roof = block(monastery, i % 2 ? 0xa94735 : 0x913d35,
      0, 12.6 + i * 3.2, 0, 63 - i * 13, 2, 40 - i * 8)
    roof.rotation.z = i % 2 ? -0.04 : 0.04
    block(monastery, 0xdab66a, 0, 13.8 + i * 3.2, 0, 64 - i * 13, 0.34, 41 - i * 8)
  }
  cylinder(monastery, 0xe6b753, 0, 23.5, 0, 0, 2.3, 6, 8)
  if (typeof world.addObstacle === 'function') world.addObstacle(283, -1090, 53, 33, 1, 25)

  // Mahamuni-inspired southern landmark, outside the main generated street grid.
  stupa(185, 1060, 1.55)
  for (const px of [-34,34]) for (const pz of [-34,34]) {
    stupa(185 + px, 1060 + pz, 0.28)
  }
  if (typeof world.addObstacle === 'function') world.addObstacle(185, 1060, 46, 46, 0, 41)

  // Riverside promenade and decorative boats on the west edge of the city.
  for (let i = -2; i <= 2; i++) {
    const z = 240 + i * 40
    block(root, 0xd9c49c, -889, 0.2, z, 22, 0.4, 10)
    block(root, 0x876a4e, -901, 0.58, z, 2, 1.2, 12)
    block(root, 0xdab96c, -881, 2.8, z + 4.5, 0.7, 5, 0.7)
  }
  return root
}

export function installMandalayMap ({
  scene,
  world,
  player,
  fleet,
  trafficV9,
  character,
  notice,
  saveProgress,
  getMission,
  isReady,
  onPauseChange
}) {
  createLandmarks(scene, world)
  const spots = [
    { id:'palace', label:'Royal Palace', category:'Heritage', x:PALACE.x,z:PALACE.z, icon:'♛',desc:'Historic citadel, moat, four bridges and royal architecture.' },
    { id:'hill', label:'Mandalay Hill Entrance', category:'Heritage', x:180, z:-966, icon:'▲', desc:'Winding switchback mountain road, Burmese Welcome Arch, panoramic viewpoint & golden summit pagoda.' },
    { id:'hill_parking', label:'Mandalay Hill Parking', category:'Heritage', x:HILL_PLAZAS.parking.x, z:HILL_PLAZAS.parking.z, icon:'🅿', desc:'Upper summit parking plaza at 46m elevation with rest zayat and Grand Covered Stairway access.' },
    { id:'hill_summit', label:'Mandalay Hill Pagoda', category:'Heritage', x:200, z:-1206, icon:'⛩', desc:'Su Taung Pyae Golden Summit Pagoda, prayer pavilions, covered corridors & eastern balcony overlooking the palace.' },
    { id:'kuthodaw', label:'Kuthodaw Pagoda',category:'Heritage',x:410,z:-1094,icon:'✦',desc:'Stylized pagoda landmark near the northern palace quarter.' },
    { id:'monastery',label:'Royal Teak Monastery',category:'Heritage',x:283,z:-1090,icon:'⌂',desc:'Tiered teak-roof monastery inspired by Mandalay architecture.' },
    { id:'mahamuni', label:'Mahamuni Quarter',category:'Heritage',x:185,z:1060,icon:'✦',desc:'Southern golden pagoda and temple court.' },
    { id:'zaycho',label:'Zay Cho Plaza',category:'Shopping',x:world.plaza.x,z:world.plaza.z,icon:'◆',desc:'Central market, storefronts, clock tower and shopping district.' },
    { id:'skyline',label:'Downtown Skyline',category:'Shopping',x:-18,z:189,icon:'🏙',desc:'V11 neon glass skyscraper district, billboards and avenue shops.' },
    { id:'depot',label:'Delivery Depot',category:'Activities',x:world.depot.x,z:world.depot.z,icon:'▣',desc:'Pick up parcel jobs and earn coins by making deliveries.' },
    { id:'home',label:'Your Land Plot',category:'Activities',x:world.plot.x,z:world.plot.z,icon:'⌂',desc:'Buy land, build your own villa, and plant a garden.' },
    { id:'river',label:'Ayeyarwady Riverside',category:'Nature',x:-874,z:320,icon:'≈',desc:'Western riverside promenade, palm trees, port marina and sunset views.' },
    { id:'shan_entrance',label:'Shan Yoma Entrance',category:'Nature',x:SHAN_YOMA_CONFIG.landmarks.entrance.x,z:SHAN_YOMA_CONFIG.landmarks.entrance.z,icon:'⛰',desc:'Foothill gateway connecting the eastern avenue to the winding Shan Yoma mountain highway.' },
    { id:'shan_village',label:'Shan Valley Village',category:'Nature',x:SHAN_YOMA_CONFIG.landmarks.village.x,z:SHAN_YOMA_CONFIG.landmarks.village.z,icon:'⌂',desc:'Traditional raised stilt-house settlement with terraced rice paddies on the lower dirt trail.' },
    { id:'shan_teashop',label:'Shan Yoma Tea Shop',category:'Nature',x:SHAN_YOMA_CONFIG.landmarks.teaShop.x,z:SHAN_YOMA_CONFIG.landmarks.teaShop.z,icon:'☕',desc:'Halfway cliffside Myanmar roadside teahouse, scenic parking terrace, and valley lookout.' },
    { id:'shan_summit',label:'Shan Yoma Summit',category:'Nature',x:SHAN_YOMA_CONFIG.landmarks.summitViewpoint.x,z:SHAN_YOMA_CONFIG.landmarks.summitViewpoint.z,icon:'▲',desc:'Cantilevered panoramic observation deck, pavilion, and rocky mountain peak at 110m elevation.' },
    { id:'bridge',label:'Yadanabon River Bridge',category:'Transport',x:-895,z:-180,icon:'⛩',desc:'Twin-tower red suspension bridge spanning the Irrawaddy River.' },
    { id:'airport',label:'International Airfield',category:'Transport',x:world.airport.x,z:world.airport.z,icon:'✈',desc:'760-unit runway, ATC control tower and 10 flyable V10 aircraft.' },
    ...ROOFTOPS.map((r,i)=>({id:`roof${i}`,label:`Rooftop Helipad ${i+1}`,category:'Transport',x:r.x,z:r.z,icon:'H',desc:'Elevated tower helipad landing site.'}))
  ]
  const css = document.createElement('style')
  css.id = 'creative-mandalay-map-style'
  css.textContent = `
  .mdMapOpen{position:absolute;right:10px;top:8px;border:1px solid #f3d59880;background:#132d36e6;color:#ffdfa0;border-radius:7px;font-size:9px;font-weight:900;padding:4px 8px;cursor:pointer;z-index:1;line-height:1.1}
  .minimapCard{position:fixed}.minimapCard #minimap{cursor:pointer}
  .mdMapOverlay[hidden]{display:none!important}
  .mdMapOverlay{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:clamp(8px,2vw,22px);background:#07121aeb;backdrop-filter:blur(12px);font-family:Inter,system-ui,-apple-system,sans-serif;color:#f9efd8}
  .mdMapShell{height:min(92dvh,900px);width:min(1330px,98vw);display:flex;flex-direction:column;border:1px solid #f5c77a66;border-radius:20px;overflow:hidden;background:linear-gradient(150deg,#0f1f2a,#0b1721 70%);box-shadow:0 24px 90px #000b}
  .mdMapHead{min-height:72px;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:13px 20px;border-bottom:1px solid #ffffff1a;background:#0c1822}
  .mdMapEyebrow{font-size:10px;letter-spacing:.24em;color:#f5c77a;font-weight:800}
  .mdMapTitle{font-size:clamp(18px,2vw,28px);font-weight:950;letter-spacing:.04em;margin:1px 0 0}
  .mdMapHeadBtns,.mdMapControls{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
  .mdMapBtn{border:1px solid #f5c77a60;background:#162a38;color:#fbe9bc;border-radius:9px;padding:9px 12px;cursor:pointer;font-weight:800;font-size:12px;white-space:nowrap}
  .mdMapBtn:hover,.mdMapBtn:focus-visible{background:#234154;outline-color:#f5c77a}
  .mdMapBtn.primary{background:linear-gradient(135deg,#ffd166,#e09f3e);color:#12242e;border-color:#ffd166}
  .mdMapBtn.cyan{background:rgba(56,189,248,.16);border-color:#38bdf899;color:#bae6fd}
  .mdMapBtn[disabled]{opacity:.45;cursor:not-allowed}
  .mdMapBody{display:grid;grid-template-columns:minmax(0,1fr) 304px;min-height:0;flex:1}
  .mdMapStage{position:relative;min-height:0;overflow:hidden;background:#0c1821;touch-action:none}
  .mdMapCanvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
  .mdMapCanvas:active{cursor:grabbing}
  .mdMapStageTop{position:absolute;left:12px;right:12px;top:12px;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;pointer-events:none}
  .mdMapTag{border:1px solid #f5c77a66;background:#0d1e29e8;color:#ffe2a8;padding:8px 11px;border-radius:8px;font-weight:900;font-size:10px;letter-spacing:.1em}
  .mdMapControls{pointer-events:auto;justify-content:flex-end}
  .mdMapSide{padding:18px;overflow:auto;background:#0d1b25;border-left:1px solid #ffffff1a}
  .mdMapSide h3{font-size:10px;letter-spacing:.14em;color:#f5c77a;margin:4px 0 10px}
  .mdMapSpotList{display:grid;gap:6px;margin:0 0 15px}
  .mdMapSpot{display:flex;gap:8px;align-items:center;width:100%;border:1px solid #ffffff1a;background:#ffffff08;color:#f3e7d0;padding:9px;text-align:left;border-radius:10px;cursor:pointer;font-size:12px}
  .mdMapSpot:hover,.mdMapSpot[aria-pressed=true]{border-color:#f5c77a;background:#f5c77a24}
  .mdMapSpotIcon{width:25px;height:25px;display:grid;place-items:center;border-radius:7px;background:#f5c77a26;color:#ffd166;font-size:15px;font-weight:900;flex-shrink:0}
  .mdMapSpot small{display:block;color:#93b6c4;font-size:10px;margin-top:2px}
  .mdMapSpotDetail{background:#122634;border:1px solid #f5c77a4d;padding:14px;border-radius:12px}
  .mdMapSpotDetail strong{font-size:16px;color:#fff7e0}.mdMapSpotDetail p{font-size:12px;color:#bdd2d8;line-height:1.5;margin:8px 0 12px}
  .mdMapDetailActions{display:flex;flex-wrap:wrap;gap:8px}
  .mdMapFooter{padding:9px 16px;font-size:10px;letter-spacing:.04em;color:#9dbac4;border-top:1px solid #ffffff19;background:#0b1721;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .mdMapFilters{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:14px}
  .mdMapFilter{border:1px solid #ffffff2b;border-radius:30px;background:transparent;color:#b2cad0;padding:5px 9px;font-size:10px;cursor:pointer}
  .mdMapFilter[aria-pressed=true]{background:#f5c77a;color:#0e1d26;border-color:#f5c77a;font-weight:800}
  @media(max-width:720px){
    .mdMapOverlay{padding:0}.mdMapShell{width:100vw;height:100dvh;border:0;border-radius:0}
    .mdMapHead{padding:12px;min-height:62px}.mdMapTitle{font-size:17px}.mdMapEyebrow{font-size:8px}
    .mdMapBody{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(210px,1fr) minmax(160px,36%)}
    .mdMapSide{border-left:0;border-top:1px solid #ffffff24;padding:11px}
    .mdMapSpotList{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
    .mdMapTag{font-size:8px;padding:6px}.mdMapBtn{font-size:11px;padding:8px}.mdMapFooter{font-size:9px}
  }`
  document.head.appendChild(css)

  const overlay = document.createElement('section')
  overlay.className = 'mdMapOverlay'
  overlay.hidden = true
  overlay.setAttribute('role','dialog')
  overlay.setAttribute('aria-label','Mandalay GTA city map')
  overlay.setAttribute('aria-modal','true')
  overlay.innerHTML = `
    <div class="mdMapShell">
      <header class="mdMapHead"><div><div class="mdMapEyebrow">MANDALAY LIFE • GTA SATELLITE ATLAS</div><div class="mdMapTitle">MANDALAY GTA CITY MAP</div></div><div class="mdMapHeadBtns"><button class="mdMapBtn" data-md-action="center">⌖ Center on me</button><button class="mdMapBtn primary" data-md-action="close" aria-label="Close map">✕ Close</button></div></header>
      <div class="mdMapBody"><div class="mdMapStage"><canvas class="mdMapCanvas" aria-label="Interactive map: drag to pan, scroll to zoom, select a landmark"></canvas><div class="mdMapStageTop"><div class="mdMapTag">N ↑ &nbsp; • &nbsp; GTA TACTICAL GPS</div><div class="mdMapControls"><button class="mdMapBtn" data-md-action="zoom-in" aria-label="Zoom in">＋</button><button class="mdMapBtn" data-md-action="zoom-out" aria-label="Zoom out">－</button></div></div></div>
      <aside class="mdMapSide"><h3>DISCOVER THE CITY</h3><div class="mdMapFilters"></div><div class="mdMapSpotList"></div><div class="mdMapSpotDetail" aria-live="polite"><strong>Choose a destination</strong><p>Select any landmark to inspect its distance, set a street-snapped GPS route, or fast travel.</p><div class="mdMapDetailActions"><button class="mdMapBtn primary" data-md-action="guide" disabled>Set GPS Waypoint</button></div></div></aside></div>
      <footer class="mdMapFooter"><span>▲ YOU &nbsp;•&nbsp; ◆ GOLD = MISSION GPS &nbsp;•&nbsp; ◆ CYAN = WAYPOINT &nbsp;•&nbsp; ✈ AIRCRAFT &nbsp;•&nbsp; ■ TOWERS</span><span>Drag to pan • Wheel / ＋ − to zoom • M / Esc to close</span></footer>
    </div>`
  document.body.appendChild(overlay)
  const canvas = overlay.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const stage = overlay.querySelector('.mdMapStage')
  const list = overlay.querySelector('.mdMapSpotList')
  const filters = overlay.querySelector('.mdMapFilters')
  const detail = overlay.querySelector('.mdMapSpotDetail')
  let selected = null
  let waypoint = null
  let category = 'All'
  let opened = false
  let zoom = 1.65
  let viewX = player.x
  let viewZ = player.z - 140
  let width = 0
  let height = 0
  let scale = 1
  let pointer = null
  let tick = null
  const cats = ['All','Heritage','Shopping','Activities','Nature','Transport']
  const coord = (x,z) => ({ x: width / 2 + (x - viewX) * scale, y: height / 2 + (z - viewZ) * scale })
  const rect = (x,z,w,h) => { const p=coord(x,z);ctx.fillRect(p.x,p.y,w*scale,h*scale) }
  const visible = s => category === 'All' || s.category === category

  const nearestCoord = (arr, v) => {
    let best = arr[0], bd = Infinity
    for (const item of arr) {
      const d = Math.abs(item - v)
      if (d < bd) { bd = d; best = item }
    }
    return best
  }
  const inRestrictedZone = (x, z) =>
    (Math.abs(x - PALACE.x) < PALACE.outerHalf + 8 && Math.abs(z - PALACE.z) < PALACE.outerHalf + 8) ||
    (x > 255 && x < 635 && z > -655 && z < 255)

  function gpsPath (sx, sz, tx, tz) {
    const airOrBoat = player.ride && (player.ride.kind === 'plane' || player.ride.kind === 'helicopter' || player.ride.kind === 'boat')
    if (airOrBoat || Math.hypot(tx - sx, tz - sz) <= 38 || inRestrictedZone(sx, sz) || inRestrictedZone(tx, tz)) {
      return [[sx, sz], [tx, tz]]
    }
    const rx1 = nearestCoord(ROADS_X, sx), rz1 = nearestCoord(ROADS_Z, sz)
    const rx2 = nearestCoord(ROADS_X, tx), rz2 = nearestCoord(ROADS_Z, tz)
    const aBlocked = inRestrictedZone(rx1, rz2)
    const bBlocked = inRestrictedZone(rx2, rz1)
    if (!aBlocked && (Math.abs(rx1 - sx) <= Math.abs(rz1 - sz) || bBlocked)) {
      return [[sx, sz], [rx1, sz], [rx1, rz2], [rx2, rz2], [tx, tz]]
    }
    if (!bBlocked) {
      return [[sx, sz], [sx, rz1], [rx2, rz1], [rx2, rz2], [tx, tz]]
    }
    return [[sx, sz], [tx, tz]]
  }

  function findSafeDropSpot (s) {
    const offsets = s.id.startsWith('roof')
      ? [[0, 22], [22, 0], [-22, 0], [0, -22]]
      : s.id === 'river'
      ? [[-8, 0], [0, 0], [-8, 18], [-8, -18]]
      : s.id === 'airport'
      ? [[64, 0], [-83, 320], [50, 280]]
      : s.id === 'hill'
      ? [[0, 0], [0, 8], [-6, 4], [6, 4]]
      : s.id.startsWith('hill_')
      ? [[0, 0], [0, 3], [0, -3], [3, 0], [-3, 0]]
      : s.id.startsWith('shan_')
      ? [[0, 0], [0, 4], [0, -4], [-4, 0], [4, 0]]
      : [[0, 0], [0, 14], [0, -14], [14, 0], [-14, 0], [0, 24], [24, 0], [-24, 0], [0, -24], [0, 38], [38, 0]]
    for (const [ox, oz] of offsets) {
      const px = s.x + ox
      const pz = s.z + oz
      if (world.waterBlocked?.(px, pz)) continue
      const blocked = world.obstacles?.some(b => px > b.minX - 1.2 && px < b.maxX + 1.2 && pz > b.minZ - 1.2 && pz < b.maxZ + 1.2)
      if (!blocked) return { x: px, z: pz }
    }
    return { x: s.x, z: s.z + 24 }
  }

  function fitCanvas () {
    const r = stage.getBoundingClientRect()
    width = Math.max(100,r.width); height = Math.max(100,r.height)
    const dpr = Math.min(window.devicePixelRatio || 1,2)
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
    scale = Math.min(width,height) / (2 * MAP_HALF) * zoom
  }
  function textAt (label,x,z,size=10,color='#a5c7cf') {
    const p=coord(x,z)
    if(p.x < -200 || p.x > width+200 || p.y < -30 || p.y > height+30) return
    ctx.font = `800 ${size}px system-ui,sans-serif`
    ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(label,p.x,p.y)
  }
  function draw () {
    if(!opened) return
    ctx.clearRect(0,0,width,height)
    const anchorX = player.inside && player.fromDoor ? player.fromDoor.x : player.x
    const anchorZ = player.inside && player.fromDoor ? player.fromDoor.z : player.z

    // Tactical dark satellite backdrop
    ctx.fillStyle='#101c24';ctx.fillRect(0,0,width,height)
    ctx.fillStyle='#192c24';rect(-MAP_HALF,-MAP_HALF,MAP_HALF*2,MAP_HALF*2)
    ctx.fillStyle='#21352c';rect(-875,-990,1815,1980)

    // Eastern & Southern farmland regions
    ctx.fillStyle='#253c2a'
    rect(960,-1180,320,2140)
    rect(-790,1010,1710,235)

    // Northern & Eastern Shan Mountain Range contour bands
    for (let mx = -840; mx <= 1180; mx += 155) {
      const m = coord(mx, -1245)
      for (const [rad, col] of [[95, '#2b4738'], [64, '#365846'], [32, '#537364']]) {
        ctx.beginPath(); ctx.fillStyle = col; ctx.ellipse(m.x, m.y, rad * scale, rad * scale, 0, 0, Math.PI * 2); ctx.fill()
      }
    }
    // Continuous Shan Yoma mountain range contour layers (East massif)
    ctx.fillStyle = '#254336'; rect(932, -980, 368, 1700)
    ctx.fillStyle = '#2f5645'; rect(1025, -950, 275, 1460)
    ctx.fillStyle = '#3c6a55'; rect(1110, -910, 185, 1180)
    const pkPt = coord(SHAN_YOMA_CONFIG.landmarks.summitPeak.x, SHAN_YOMA_CONFIG.landmarks.summitPeak.z)
    for (const [rx, rz, col] of [[115, 155, '#467861'], [76, 102, '#588a71'], [38, 48, '#759d84']]) {
      ctx.beginPath(); ctx.fillStyle = col; ctx.ellipse(pkPt.x, pkPt.y, rx * scale, rz * scale, 0.12, 0, Math.PI * 2); ctx.fill()
    }

    // Irrawaddy River, shoreline promenade, port dock & Yadanabon Suspension Bridge
    ctx.fillStyle='#17526e';rect(RIVER.minX,-MAP_HALF,RIVER.maxX-RIVER.minX,MAP_HALF*2)
    ctx.fillStyle='#247296';rect(RIVER.minX+14,-MAP_HALF,8,MAP_HALF*2)
    ctx.fillStyle='#457078';rect(RIVER.maxX,-MAP_HALF,10,MAP_HALF*2)
    ctx.fillStyle='#d15241';rect(RIVER.minX-18,-187,144,14)

    // Road grid & golden main avenue centerlines
    ctx.fillStyle='#2c3a44'
    for(const x of ROADS_X){rect(x-6.5,-MAP_HALF+20,13,MAP_HALF*2-40)}
    for(const z of ROADS_Z){rect(-832,z-6.5,MAP_HALF-20+832,13)}
    ctx.fillStyle='#d49e35'
    for(let i=0;i<ROADS_X.length;i+=4){const x=ROADS_X[i];if(x>-490&&x<610)rect(x-.8,-880,1.6,1760)}
    for(let i=0;i<ROADS_Z.length;i+=4){const z=ROADS_Z[i];if(z>-480&&z<610)rect(-820,z-.8,1640,1.6)}

    // Royal Palace complex drawn cleanly above road grid
    const o=PALACE.outerHalf,i=PALACE.innerHalf,m=PALACE.wallHalf
    ctx.fillStyle='#1e688a';rect(PALACE.x-o,PALACE.z-o,2*o,2*o)
    ctx.fillStyle='#2d4e38';rect(PALACE.x-i,PALACE.z-i,2*i,2*i)
    ctx.strokeStyle='#c2614f';ctx.lineWidth=Math.max(1.8,5*scale)
    const w=coord(PALACE.x-m,PALACE.z-m)
    ctx.strokeRect(w.x,w.y,2*m*scale,2*m*scale)
    ctx.fillStyle='#d9b46c';rect(PALACE.x-24,PALACE.z-24,48,48)
    ctx.fillStyle='#a84134';rect(PALACE.x-17,PALACE.z-17,34,34)
    for(const b of BRIDGES){ctx.fillStyle='#e7cf9d';rect(b.x-(b.axis==='z'?7:21),b.z-(b.axis==='z'?21:7),b.axis==='z'?14:42,b.axis==='z'?42:14)}

    // Reconciled Mandalay Hill elevation contours centered on true summit massif (clearing Monastery & Kuthodaw)
    const hillBase = coord(175, -1128)
    for (const [rx, rz, rot, col] of [[158, 148, -0.18, '#284a36'], [114, 112, -0.2, '#356046']]) {
      ctx.beginPath(); ctx.fillStyle = col; ctx.ellipse(hillBase.x, hillBase.y, rx * scale, rz * scale, rot, 0, Math.PI * 2); ctx.fill()
    }
    const hillTop = coord(206, -1222)
    for (const [rx, rz, col] of [[78, 62, '#447654'], [46, 36, '#5c8d65'], [20, 16, '#d9b86c']]) {
      ctx.beginPath(); ctx.fillStyle = col; ctx.ellipse(hillTop.x, hillTop.y, rx * scale, rz * scale, 0, 0, Math.PI * 2); ctx.fill()
    }

    // Winding Mandalay Hill mountain highway & covered pagoda stairways
    if (HILL_ROAD_SAMPLES.length >= 2) {
      ctx.save()
      ctx.strokeStyle = '#374752'
      ctx.lineWidth = Math.max(3.2, 8.8 * scale)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      const h0 = coord(HILL_ROAD_SAMPLES[0].x, HILL_ROAD_SAMPLES[0].z)
      ctx.moveTo(h0.x, h0.y)
      for (let i = 1; i < HILL_ROAD_SAMPLES.length; i++) {
        const hp = coord(HILL_ROAD_SAMPLES[i].x, HILL_ROAD_SAMPLES[i].z)
        ctx.lineTo(hp.x, hp.y)
      }
      ctx.stroke()
      ctx.strokeStyle = '#eab308'
      ctx.lineWidth = Math.max(0.9, 1.5 * scale)
      ctx.stroke()
      // Grand Covered Stairway from Parking (200,-1175.5) -> Summit Pagoda (200,-1198.5)
      const s0 = coord(200, -1175.5)
      const s1 = coord(200, -1198.5)
      ctx.strokeStyle = '#dc2626'
      ctx.lineWidth = Math.max(2.4, 6.2 * scale)
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke()
      ctx.restore()
    }

    // Shan Yoma village dirt trail & winding two-way mountain highway
    if (DIRT_ROAD_SAMPLES.length >= 2) {
      ctx.save()
      ctx.strokeStyle = '#8b6c4a'
      ctx.lineWidth = Math.max(2, 5.2 * scale)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      const d0 = coord(DIRT_ROAD_SAMPLES[0].x, DIRT_ROAD_SAMPLES[0].z)
      ctx.moveTo(d0.x, d0.y)
      for (let i = 1; i < DIRT_ROAD_SAMPLES.length; i++) {
        const dp = coord(DIRT_ROAD_SAMPLES[i].x, DIRT_ROAD_SAMPLES[i].z)
        ctx.lineTo(dp.x, dp.y)
      }
      ctx.stroke()
      ctx.restore()
    }
    if (MAIN_ROAD_SAMPLES.length >= 2) {
      ctx.save()
      ctx.strokeStyle = '#374752'
      ctx.lineWidth = Math.max(3.2, 9.0 * scale)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      const m0 = coord(MAIN_ROAD_SAMPLES[0].x, MAIN_ROAD_SAMPLES[0].z)
      ctx.moveTo(m0.x, m0.y)
      for (let i = 1; i < MAIN_ROAD_SAMPLES.length; i++) {
        const mp = coord(MAIN_ROAD_SAMPLES[i].x, MAIN_ROAD_SAMPLES[i].z)
        ctx.lineTo(mp.x, mp.y)
      }
      ctx.stroke()
      ctx.strokeStyle = '#eab308'
      ctx.lineWidth = Math.max(0.9, 1.5 * scale)
      ctx.stroke()
      ctx.restore()
    }

    // V10 Expanded Airport apron, 760-unit runway, terminal & ATC tower
    ctx.fillStyle='#23313b';rect(278,-600,238,800)
    ctx.fillStyle='#151f26';rect(world.airport.x-world.airport.runwayWidth/2,world.airport.z-world.airport.runwayLength/2,world.airport.runwayWidth,world.airport.runwayLength)
    ctx.fillStyle='#f0e5c8';for(let rz=-540;rz<=160;rz+=32)rect(world.airport.x-1,rz-6,2,12)

    // All 3D city building footprints colored by height (V11 skyscrapers highlighted in cyan)
    if (world.obstacles?.length) {
      for (const b of world.obstacles) {
        const bw = b.maxX - b.minX, bd = b.maxZ - b.minZ
        if (bw < 2 && bd < 2) continue
        ctx.fillStyle = (b.height || 10) > 36 ? '#38bdf8' : (b.height || 10) > 14 ? '#425866' : '#30414c'
        rect(b.minX, b.minZ, bw, bd)
      }
    }

    // Player's buyable land plot & Mahamuni southern temple court
    ctx.fillStyle=world.houseCollision ? '#34d399' : '#f5c77a';rect(world.plot.x-14,world.plot.z-15,28,30)
    ctx.fillStyle='#3d684a';rect(185-56,1060-56,112,112)

    // District labels
    textAt('ROYAL QUARTER',PALACE.x,PALACE.z+125,10,'#f5e4bd')
    textAt('DOWNTOWN', 20,230,11,'#8eb5b8')
    textAt('SOUTH CITY',185,880,10,'#8ab09f')
    textAt('INTERNATIONAL AIRFIELD',402,265,10,'#7dd3fc')
    textAt('IRRAWADDY RIVER',-845,660,10,'#7ec4db')
    textAt('MANDALAY HILL',158,-1020,10,'#bbf7d0')
    textAt('SUMMIT PAGODA',206,-1262,9.5,'#fde047')
    textAt('KUTHODAW PAGODA',410,-1138,9,'#fef08a')
    textAt('SHAN MOUNTAINS',-120,-1165,10,'#9ec2ae')
    textAt('SHAN YOMA HILLS',1125,180,10,'#a7f3d0')
    textAt('TEA SHOP',SHAN_YOMA_CONFIG.landmarks.teaShop.x-4,SHAN_YOMA_CONFIG.landmarks.teaShop.z+28,9,'#fde68a')
    textAt('SUMMIT VIEWPOINT',SHAN_YOMA_CONFIG.landmarks.summitViewpoint.x-6,SHAN_YOMA_CONFIG.landmarks.summitViewpoint.z-26,9.5,'#fcd34d')

    // Live traffic, aircraft & boat blips
    if (trafficV9?.actors?.length) {
      ctx.fillStyle='#94a3b8'
      for (const t of trafficV9.actors) {
        const tp = coord(t.x, t.z)
        ctx.fillRect(tp.x - 1.5, tp.y - 1.5, 3, 3)
      }
    }
    if (fleet?.vehicles?.length) {
      for (const v of fleet.vehicles) {
        const vp = coord(v.x, v.z)
        if (v.kind === 'plane' || v.kind === 'helicopter') {
          ctx.save(); ctx.translate(vp.x, vp.y); ctx.rotate(v.yaw || 0)
          ctx.fillStyle = '#38bdf8'
          ctx.beginPath(); ctx.moveTo(0,-5); ctx.lineTo(4,3); ctx.lineTo(0,1); ctx.lineTo(-4,3); ctx.closePath(); ctx.fill()
          ctx.restore()
        } else if (v.kind === 'boat') {
          ctx.fillStyle = '#6ee7b7'
          ctx.fillRect(vp.x - 2.5, vp.y - 2.5, 5, 5)
        }
      }
    }

    // Street-snapped GTA GPS routes for custom waypoint (cyan) and active mission/depot (gold)
    const drawGps = (pts, color, glow) => {
      if (pts.length < 2) return
      ctx.save()
      ctx.lineCap='round';ctx.lineJoin='round'
      ctx.strokeStyle=glow;ctx.lineWidth=6
      ctx.beginPath();const p0=coord(pts[0][0],pts[0][1]);ctx.moveTo(p0.x,p0.y)
      for(let k=1;k<pts.length;k++){const pk=coord(pts[k][0],pts[k][1]);ctx.lineTo(pk.x,pk.y)}
      ctx.stroke()
      ctx.strokeStyle=color;ctx.lineWidth=2.6
      ctx.beginPath();ctx.moveTo(p0.x,p0.y)
      for(let k=1;k<pts.length;k++){const pk=coord(pts[k][0],pts[k][1]);ctx.lineTo(pk.x,pk.y)}
      ctx.stroke()
      ctx.restore()
    }
    if(waypoint){
      drawGps(gpsPath(anchorX, anchorZ, waypoint.x, waypoint.z), '#38bdf8', 'rgba(56,189,248,0.28)')
    }
    const job = typeof getMission === 'function' ? getMission() : null
    const target = job?.destination || world.depot
    if (target) {
      drawGps(gpsPath(anchorX, anchorZ, target.x, target.z), '#ffd166', 'rgba(255,209,102,0.28)')
    }

    // POIs rendered above roads
    for(const s of spots){if(!visible(s))continue;const p=coord(s.x,s.z)
      if(p.x < -40 || p.x > width+40 || p.y < -40 || p.y > height+40)continue
      const r=s===selected?13:s===waypoint?12:10
      ctx.beginPath();ctx.fillStyle=s===selected?'#ffd166':s===waypoint?'#38bdf8':'#102430';ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill()
      ctx.strokeStyle=s===waypoint?'#e0f2fe':'#f5c77a';ctx.lineWidth=2;ctx.stroke()
      ctx.fillStyle=(s===selected||s===waypoint)?'#0e1d26':'#ffe4a7';ctx.font='bold 12px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s.icon,p.x,p.y)
      if(zoom>1.25 || s===selected || s===waypoint){ctx.textBaseline='alphabetic';ctx.font='700 10px system-ui,sans-serif';
        const tw=ctx.measureText(s.label).width;ctx.fillStyle='#0c1a24e6';ctx.fillRect(p.x-tw/2-7,p.y+13,tw+14,16)
        ctx.fillStyle='#fff0ca';ctx.fillText(s.label,p.x,p.y+25)}
    }

    // Active delivery diamond marker
    if (target) {
      const j = coord(target.x,target.z)
      if (j.x > -18 && j.x < width+18 && j.y > -18 && j.y < height+18) {
        ctx.save();ctx.translate(j.x,j.y);ctx.rotate(Math.PI/4)
        ctx.fillStyle='#ffa955';ctx.fillRect(-5.5,-5.5,11,11)
        ctx.strokeStyle='#0c1821';ctx.lineWidth=2;ctx.strokeRect(-5.5,-5.5,11,11)
        ctx.restore()
        ctx.font='800 10px system-ui,sans-serif';ctx.fillStyle='#ffd166';ctx.textAlign='left'
        ctx.fillText(job ? 'ACTIVE DELIVERY' : 'DELIVERY DEPOT',j.x+12,j.y-7)
      }
    }

    // Player FOV cone & directional chevron
    const me=coord(anchorX,anchorZ)
    ctx.save(); ctx.translate(me.x, me.y); ctx.rotate(player.yaw || 0)
    const cone = ctx.createRadialGradient(0, 0, 2, 0, 0, 32)
    cone.addColorStop(0, 'rgba(255,255,255,0.28)')
    cone.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = cone
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 32, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45); ctx.closePath(); ctx.fill()

    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0c1821'; ctx.lineWidth = 2.2
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6.5, 6); ctx.lineTo(0, 2.5); ctx.lineTo(-6.5, 6); ctx.closePath()
    ctx.fill(); ctx.stroke()
    ctx.restore()

    ctx.fillStyle='#ffffff';ctx.font='900 10px system-ui,sans-serif';ctx.textAlign='left';ctx.fillText('YOU',me.x+13,me.y+4)
    ctx.fillStyle='#f5c77a';ctx.font='900 18px system-ui,sans-serif';ctx.textAlign='left';ctx.fillText('N ↑',15,height-19)
  }
  function renderList () {
    filters.replaceChildren()
    for(const c of cats){const b=document.createElement('button');b.type='button';b.className='mdMapFilter';b.textContent=c;b.setAttribute('aria-pressed',String(category===c));b.addEventListener('click',()=>{category=c;renderList();draw()});filters.appendChild(b)}
    list.replaceChildren()
    for(const s of spots.filter(visible)){
      const b=document.createElement('button');b.type='button';b.className='mdMapSpot';b.setAttribute('aria-pressed',String(s===selected))
      const icon=document.createElement('span');icon.className='mdMapSpotIcon';icon.textContent=s.icon
      const label=document.createElement('span');label.textContent=s.label
      const sub=document.createElement('small');sub.textContent=s.category;label.appendChild(sub)
      b.append(icon,label);b.addEventListener('click',()=>select(s,true));list.appendChild(b)
    }
  }
  function select (s, center=false) {
    selected=s
    if(center){viewX=s.x;viewZ=s.z;zoom=Math.max(zoom,1.9);fitCanvas()}
    const anchorX = player.inside && player.fromDoor ? player.fromDoor.x : player.x
    const anchorZ = player.inside && player.fromDoor ? player.fromDoor.z : player.z
    const distance=Math.round(Math.hypot(anchorX-s.x,anchorZ-s.z))
    const ang = Math.atan2(s.x - anchorX, -(s.z - anchorZ))
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    const dir = dirs[Math.round(((ang * 180) / Math.PI + 360) % 360 / 45) % 8]

    detail.replaceChildren()
    const strong=document.createElement('strong');strong.textContent=s.label
    const p=document.createElement('p');p.textContent=`${s.desc} (${distance}m ${dir})`
    const actions=document.createElement('div');actions.className='mdMapDetailActions'

    const btn=document.createElement('button');btn.type='button';btn.className='mdMapBtn primary'
    btn.textContent = waypoint === s ? '✕ Clear Waypoint' : '◆ Set GPS Waypoint'
    btn.addEventListener('click',()=>{
      waypoint = waypoint === s ? null : s
      select(s, false)
    })
    actions.appendChild(btn)

    const travel=document.createElement('button');travel.type='button';travel.className='mdMapBtn cyan'
    const canTravel = !player.ride && !player.inside && !player.roofPad
    travel.textContent = '⌖ Fast Travel'
    travel.disabled = !canTravel
    if (!canTravel) travel.title = 'Exit vehicle or building first to fast travel'
    travel.addEventListener('click',()=>{
      if (player.ride || player.inside || player.roofPad) return
      const spot = findSafeDropSpot(s)
      const dropY = world.groundHeightAt?.(spot.x, spot.z, 150) || 0
      Object.assign(player, { x: spot.x, z: spot.z, y: dropY, vy: 0, grounded: true })
      character?.setPosition?.(player.x, dropY, player.z, player.yaw)
      saveProgress?.()
      close()
      notice?.(`Fast traveled to ${s.label}.`)
    })
    actions.appendChild(travel)

    detail.append(strong,p,actions)
    renderList();draw()
  }
  function open () {
    if(opened || (typeof isReady==='function' && !isReady())) return
    opened=true;overlay.hidden=false
    if(onPauseChange)onPauseChange(true)
    viewX=player.inside && player.fromDoor ? player.fromDoor.x : player.x
    viewZ=(player.inside && player.fromDoor ? player.fromDoor.z : player.z)-140
    zoom=window.innerWidth<720?1.35:1.65
    fitCanvas();renderList();draw();tick=setInterval(draw,175)
    overlay.querySelector('[data-md-action="close"]').focus()
  }
  function close () {
    if(!opened)return
    opened=false;overlay.hidden=true;clearInterval(tick);tick=null
    if(onPauseChange)onPauseChange(false)
  }
  for(const b of overlay.querySelectorAll('[data-md-action]')){
    b.addEventListener('click',()=>{
      const a=b.dataset.mdAction
      if(a==='close')close()
      if(a==='center'){
        viewX=player.inside && player.fromDoor ? player.fromDoor.x : player.x
        viewZ=player.inside && player.fromDoor ? player.fromDoor.z : player.z
        draw()
      }
      if(a==='zoom-in'||a==='zoom-out'){zoom=Math.min(7,Math.max(.7,zoom*(a==='zoom-in'?1.3:1/1.3)));fitCanvas();draw()}
    })
  }
  overlay.addEventListener('pointerdown',event=>{if(event.target===overlay)close()})
  stage.addEventListener('wheel',event=>{event.preventDefault();zoom=Math.min(7,Math.max(.7,zoom*(event.deltaY<0?1.15:1/1.15)));fitCanvas();draw()},{passive:false})
  canvas.addEventListener('pointerdown',e=>{e.preventDefault();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,originX:viewX,originZ:viewZ};canvas.setPointerCapture(e.pointerId)})
  canvas.addEventListener('pointermove',e=>{if(!pointer||e.pointerId!==pointer.id)return;viewX=pointer.originX-(e.clientX-pointer.x)/scale;viewZ=pointer.originZ-(e.clientY-pointer.y)/scale;draw()})
  canvas.addEventListener('pointerup',e=>{
    if(!pointer||e.pointerId!==pointer.id)return
    const moved=Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)
    pointer=null
    if(moved>10)return
    const r=canvas.getBoundingClientRect();const mx=e.clientX-r.left,my=e.clientY-r.top
    const found=spots.filter(visible).map(s=>({s,p:coord(s.x,s.z)})).find(({p})=>Math.hypot(p.x-mx,p.y-my)<24)
    if(found)select(found.s)
  })
  canvas.addEventListener('pointercancel',()=>{pointer=null})
  document.addEventListener('keydown',e=>{
    if(e.code==='KeyM'){e.preventDefault();e.stopImmediatePropagation();opened?close():open();return}
    if(opened){e.stopImmediatePropagation();if(e.code==='Escape'){e.preventDefault();close()}}
  },true)
  window.addEventListener('resize',()=>{if(opened){fitCanvas();draw()}})
  const minimap=document.getElementById('minimap')
  minimap?.addEventListener('click',open)
  minimap?.addEventListener('keydown',e=>{if(e.code==='Enter'){e.preventDefault();open()}})
  if(minimap){minimap.setAttribute('role','button');minimap.setAttribute('aria-label','Open full Mandalay city map');minimap.tabIndex=0}
  const mm=minimap?.closest('.minimapCard')
  if(mm){const b=document.createElement('button');b.className='mdMapOpen';b.type='button';b.textContent='MAP ⛶';b.addEventListener('click',open);mm.appendChild(b)}
  const mobile=document.querySelector('.mobileButtons')
  if(mobile){const b=document.createElement('button');b.className='mobileBtn';b.type='button';b.textContent='MAP';b.addEventListener('click',open);mobile.appendChild(b)}
  return { open,close,isOpen:()=>opened,getWaypoint:()=>waypoint,landmarks:spots }
}
