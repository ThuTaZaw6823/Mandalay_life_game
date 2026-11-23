import * as THREE from 'three'
import { SHAN_YOMA_CONFIG } from './config.js'
import {
  MAIN_ROAD_SAMPLES,
  DIRT_ROAD_SAMPLES,
  SHAN_PLAZAS,
  sampleShanYomaSurface,
  enforceShanYomaGuardrails
} from './road.js'
import {
  rawShanYomaHeight,
  shanYomaHeightAt,
  shanYomaNormalAt,
  buildShanYomaTerrainMesh,
  buildDistantShanRanges
} from './terrain.js'
import { buildShanYomaRoadMeshes } from './road-mesh.js'
import { buildShanYomaVegetation } from './vegetation.js'
import { buildShanYomaLandmarks } from './landmarks.js'

export {
  SHAN_YOMA_CONFIG,
  MAIN_ROAD_SAMPLES,
  DIRT_ROAD_SAMPLES,
  SHAN_PLAZAS,
  sampleShanYomaSurface,
  enforceShanYomaGuardrails,
  shanYomaHeightAt,
  shanYomaNormalAt
}

function clearOverlappingEasternFarmland (world, shanGroup) {
  const m = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const scl = new THREE.Vector3()
  const zeroScl = new THREE.Vector3(0, 0, 0)
  const b = SHAN_YOMA_CONFIG.bounds

  for (const group of [...world.city.children]) {
    if (!group || group === shanGroup || group.name?.startsWith('V11_') || group.name?.startsWith('V8')) {
      continue
    }
    group.traverse?.(obj => {
      if (obj === shanGroup || obj.name?.startsWith('SHAN_YOMA')) return
      if (obj.isInstancedMesh) {
        let changed = false
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, m)
          m.decompose(pos, quat, scl)
          if (
            pos.x >= b.minX - 6 &&
            pos.x <= b.maxX + 8 &&
            pos.z >= b.minZ - 16 &&
            pos.z <= b.maxZ + 16 &&
            pos.y >= 0 &&
            pos.y <= 0.45
          ) {
            m.compose(pos, quat, zeroScl)
            obj.setMatrixAt(i, m)
            changed = true
          }
        }
        if (changed) obj.instanceMatrix.needsUpdate = true
      } else if (
        obj.isMesh &&
        obj.position.x >= b.minX - 4 &&
        obj.position.x <= b.maxX + 8 &&
        obj.position.z >= b.minZ - 25 &&
        obj.position.z <= b.maxZ + 25 &&
        obj.position.y >= 0 &&
        obj.position.y <= 0.45 &&
        obj.scale.y <= 0.45
      ) {
        obj.visible = false
      }
    })
  }
}

export function installShanYoma (World, opts = {}) {
  if (World.prototype.__shanYomaInstalled) return
  World.prototype.__shanYomaInstalled = true

  const originalOuter = World.prototype.makeOuterDistricts
  const originalFinalize = World.prototype.finalizeWindows
  const originalGround = World.prototype.groundHeightAt
  const originalClock = World.prototype.setTimeOfDay
  const originalWeather = World.prototype.setWeather
  const originalUpdate = World.prototype.update

  World.prototype.groundHeightAt = function (x, z, currentY = 0) {
    const shanY = shanYomaHeightAt(x, z, currentY)
    if (shanY !== null) return shanY
    return originalGround.call(this, x, z, currentY)
  }

  World.prototype.surfaceNormalAt = function (x, z, currentY = 0) {
    const shanY = shanYomaHeightAt(x, z, currentY)
    if (shanY !== null) return shanYomaNormalAt(x, z, currentY)
    const eps = 1.2
    const hL = this.groundHeightAt(x - eps, z, currentY)
    const hR = this.groundHeightAt(x + eps, z, currentY)
    const hD = this.groundHeightAt(x, z - eps, currentY)
    const hU = this.groundHeightAt(x, z + eps, currentY)
    const nx = hL - hR
    const nz = hD - hU
    const ny = 2 * eps
    const len = Math.hypot(nx, ny, nz) || 1
    return { x: nx / len, y: ny / len, z: nz / len }
  }

  const originalGuardrails = World.prototype.enforceMountainGuardrails
  World.prototype.enforceMountainGuardrails = function (x, z, prevX, prevZ, radius = 1.6, refY = null) {
    const shan = enforceShanYomaGuardrails(x, z, prevX, prevZ, radius, refY)
    if (shan.blocked) return shan
    if (typeof originalGuardrails === 'function') {
      return originalGuardrails.call(this, x, z, prevX, prevZ, radius, refY)
    }
    return shan
  }

  World.prototype.makeOuterDistricts = function (...args) {
    const out = originalOuter.apply(this, args)
    const mobile = Boolean(opts.mobile)
    const state = {
      mobile,
      roadMaterials: [],
      lampMaterials: [],
      windowMaterials: [],
      smokeMaterials: [],
      smokePuffs: [],
      mistRibbons: [],
      mistMaterial: null,
      root: null
    }
    this.__shanYoma = state

    const shanGroup = new THREE.Group()
    shanGroup.name = 'SHAN_YOMA_MOUNTAIN_EXPANSION'
    this.city.add(shanGroup)
    state.root = shanGroup

    shanGroup.add(buildShanYomaTerrainMesh(mobile))
    buildDistantShanRanges(shanGroup, state, mobile)
    buildShanYomaRoadMeshes(shanGroup, state)
    buildShanYomaVegetation(shanGroup, mobile)
    buildShanYomaLandmarks(this, shanGroup, state)

    return out
  }

  World.prototype.finalizeWindows = function (...args) {
    const out = originalFinalize.apply(this, args)
    if (this.__shanYoma?.root) {
      clearOverlappingEasternFarmland(this, this.__shanYoma.root)
    }
    return out
  }

  World.prototype.setTimeOfDay = function (hours, nightStrength) {
    originalClock.call(this, hours, nightStrength)
    const s = this.__shanYoma
    if (!s) return

    const dusk = hours >= 17.5 || hours < 6.4
    const morningMist = hours >= 5.2 && hours < 9.8
    const lampIntensity = dusk ? 0.4 + nightStrength * 2.2 : 0.1
    const winIntensity = dusk ? 0.35 + nightStrength * 1.15 : 0.04

    for (const m of s.lampMaterials) m.emissiveIntensity = lampIntensity
    for (const m of s.windowMaterials) m.emissiveIntensity = winIntensity

    if (s.mistMaterial) {
      const baseOp = morningMist ? 0.34 : dusk ? 0.14 : 0.22
      s.mistMaterial.opacity = baseOp * (1 - nightStrength * 0.45)
      s.mistMaterial.color.setHex(hours > 16.5 && hours < 19 ? 0xf5d6cc : 0xe4f1f8)
    }
  }

  World.prototype.setWeather = function (kind) {
    originalWeather.call(this, kind)
    const s = this.__shanYoma
    if (!s) return
    const wet = kind === 'rain' || kind === 'storm'
    for (const m of s.roadMaterials) {
      m.roughness = wet ? 0.26 : 0.88
      m.metalness = wet ? 0.28 : 0.04
    }
  }

  World.prototype.update = function (t, dt) {
    originalUpdate.call(this, t, dt)
    const s = this.__shanYoma
    if (!s) return

    for (const mr of s.mistRibbons) {
      mr.mesh.position.x = mr.baseX + Math.sin(t * 0.04 + mr.phase) * 14
      mr.mesh.position.z = mr.baseZ + Math.cos(t * 0.03 + mr.phase) * 10
    }
    for (const sp of s.smokePuffs) {
      const cycle = ((t * 0.22 + sp.phase) % 1 + 1) % 1
      sp.mesh.position.y = sp.baseY + cycle * 9.5
      sp.mesh.position.x = sp.baseX + Math.sin(cycle * 3.2 + sp.phase) * 1.4
      sp.mesh.scale.setScalar(0.85 + cycle * 1.65)
    }
  }
}
