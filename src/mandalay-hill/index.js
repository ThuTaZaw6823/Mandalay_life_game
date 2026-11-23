import * as THREE from 'three'
import { MANDALAY_HILL_CONFIG, MANDALAY_OVERLOOK } from './config.js'
import {
  HILL_ROAD_SAMPLES,
  HILL_PLAZAS,
  HILL_STAIRS,
  TURNOUT_ANCHOR,
  queryHillRoad,
  queryHillStairs,
  sampleMandalayHillSurface,
  enforceMandalayHillGuardrails
} from './road.js'
import {
  rawMandalayHillHeight,
  mandalayHillHeightAt,
  mandalayHillNormalAt,
  buildMandalayHillTerrainMesh
} from './terrain.js'
import { buildMandalayHillRoadMeshes } from './road-mesh.js'
import { buildMandalayHillPagodaComplex } from './pagoda.js'
import { buildMandalayHillVegetation } from './vegetation.js'

export {
  MANDALAY_HILL_CONFIG,
  MANDALAY_OVERLOOK,
  HILL_ROAD_SAMPLES,
  HILL_PLAZAS,
  HILL_STAIRS,
  TURNOUT_ANCHOR,
  queryHillRoad,
  queryHillStairs,
  sampleMandalayHillSurface,
  enforceMandalayHillGuardrails,
  rawMandalayHillHeight,
  mandalayHillHeightAt,
  mandalayHillNormalAt
}

export function buildMandalayHillComplex (world, parent, v11State) {
  const hillState = {
    roadMaterials: [],
    lampMaterials: [],
    goldMaterials: [],
    beacons: v11State?.beacons || []
  }
  if (v11State) {
    v11State.mandalayHill = hillState
  }

  const group = new THREE.Group()
  group.name = 'MANDALAY_HILL_REALISTIC_REMASTER'
  parent.add(group)

  group.add(buildMandalayHillTerrainMesh(Boolean(v11State?.mobile)))
  buildMandalayHillRoadMeshes(group, hillState)
  buildMandalayHillPagodaComplex(world, group, hillState)
  buildMandalayHillVegetation(group, Boolean(v11State?.mobile))

  return group
}

export function updateMandalayHillTime (v11State, hours, nightStrength) {
  const hs = v11State?.mandalayHill
  if (!hs) return
  const dusk = hours >= 17.5 || hours < 6.4
  const lampGlow = dusk ? 0.38 + nightStrength * 2.1 : 0.12
  const goldGlow = dusk ? 0.25 + nightStrength * 0.85 : 0.2

  for (const m of hs.lampMaterials) m.emissiveIntensity = lampGlow
  for (const m of hs.goldMaterials) m.emissiveIntensity = goldGlow
}

export function updateMandalayHillWeather (v11State, kind) {
  const hs = v11State?.mandalayHill
  if (!hs) return
  const wet = kind === 'rain' || kind === 'storm'
  for (const m of hs.roadMaterials) {
    m.roughness = wet ? 0.25 : 0.88
    m.metalness = wet ? 0.28 : 0.04
  }
}
