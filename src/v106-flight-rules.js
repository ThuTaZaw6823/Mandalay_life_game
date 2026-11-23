/**
 * Mandalay Life V10.6 — vehicle / flight safety rules.
 * Flight HUD altitude uses game scale: 100 vertical game units = 1 km.
 * Velocities are still interpreted as m/s for the mph HUD conversion.
 * 50 mph takeoff/min = 22.352 m/s; max 350 mph = 156.464 m/s.
 * All speed constraints are gameplay rules, not real aircraft physics.
 */
export const FLIGHT_RULES = Object.freeze({
  takeoffMph: 50,
  cruiseMph: 350, // maximum speed, not a forced constant speed
  takeoffSpeed: 50 * 0.44704,
  cruiseSpeed: 350 * 0.44704,
  gearAltitude: 50, // 0.50 km in the game (100 altitude units = 1 km)
  maxAltitude: 900,
  gameHeightPerKm: 100,
  planeAccelMphPerSecond: 58, // smooth climb 0 -> 50 mph < 1s; up to 350 mph ~6s
  planeDecelMphPerSecond: 24,
  planeBrakeMphPerSecond: 85,
  planeGroundCoastMphPerSecond: 14, // rolling friction on runway
  planeLandingDecelMphPerSecond: 65,
  planeMinAirborneMph: 50, // minimum airborne flight speed
  planeMaxMph: 350,
  planeLandingMph: 50,
  planeLandingSpeed: 50 * 0.44704,
  touchdownRearHoldSeconds: 0.45,
  touchdownNoseLowerSeconds: 0.75,
  touchdownNoseUpRadians: 0.12,
  touchdownRearHeight: 0.0,
  heliHorizontalClearance: 0.5,
  stopThreshold: 0.075
})

// ML_V1061_SMOOTH_FLIGHT: flight HUD is in game km, NOT real metres.
export function gameAltitudeKm (altitude) {
  return Math.max(0, Number(altitude) || 0) / FLIGHT_RULES.gameHeightPerKm
}

// ML_V1062_PLANE_SPEED / ML_V1063_ROLLING_LANDING:
// All velocities internal m/s, HUD in mph. Min 50 mph, max 500 mph.
// Airborne neutral smoothly coasts to min 50 mph; ground coasts smoothly to 0.
export function planeTargetSpeedMph (vehicle, input) {
  const airborne = (vehicle.alt || 0) > 0.15
  const current = Math.max(0, vehicleSpeedMph(vehicle))
  if (!airborne) {
    if (input.forward) {
      vehicle.__groundLaunch = 0.5
      return FLIGHT_RULES.planeMaxMph
    }
    if (input.back) {
      vehicle.__groundLaunch = 0
      return 0
    }
    return (vehicle.__groundLaunch || 0) > 0
      ? Math.max(current, FLIGHT_RULES.takeoffMph)
      : 0
  }
  if (input.fast && !input.jump) return FLIGHT_RULES.planeLandingMph
  if (input.forward) return FLIGHT_RULES.planeMaxMph
  return FLIGHT_RULES.planeMinAirborneMph
}

/**
 * Smooth landing flare & touchdown pitch transition without vertical jumps.
 */
export function advancePlaneTouchdown (v, desiredAltitude, floor, climbInput, dt) {
  const step = Math.max(0, Math.min(0.1, Number(dt) || 0))
  const heightAboveFloor = Math.max(0, desiredAltitude - floor)
  if (v.alt > floor + 0.15 && heightAboveFloor <= 4.5 && climbInput < 0) {
    v.touchdownStage = 'FLARE'
    const flareBlend = Math.min(1, heightAboveFloor / 4.5)
    v.touchdownPitch = FLIGHT_RULES.touchdownNoseUpRadians * (0.4 + 0.6 * flareBlend)
  } else if (desiredAltitude <= floor + 0.08) {
    v.touchdownStage = (v.velocity || 0) > 1 ? 'ROLLOUT' : 'GROUND'
    v.touchdownPitch = Math.max(0, (v.touchdownPitch || 0) - step * 0.25)
  } else {
    v.touchdownStage = null
    v.touchdownPitch = Math.max(0, (v.touchdownPitch || 0) - step * 0.35)
  }
  return desiredAltitude
}

/** Smooth throttle, braking and landing deceleration; no frame jumps. */
export function smoothPlaneVelocity (current, target, dt, overrideMphPerSecond = null) {
  const from = Math.max(0, Number(current) || 0)
  const to = Math.max(0, Number(target) || 0)
  // A suspended background tab must not create a huge one-frame speed jump.
  const stepSeconds = Math.max(0, Math.min(0.1, Number(dt) || 0))
  const mphPerSecond = overrideMphPerSecond ?? (
    to > from ? FLIGHT_RULES.planeAccelMphPerSecond
      : FLIGHT_RULES.planeDecelMphPerSecond
  )
  const change = Math.max(0, mphPerSecond) * 0.44704 * stepSeconds
  if (Math.abs(to - from) <= change) return to
  return from + Math.sign(to - from) * change
}

export function vehicleSpeedMph (vehicle) {
  return Math.abs(Number(vehicle?.velocity) || 0) / 0.44704
}

export function isVehicleStopped (vehicle) {
  return Math.abs(Number(vehicle?.velocity) || 0) <= FLIGHT_RULES.stopThreshold
}

/**
 * V10.6.1 uses the same V10.6 fixed-wing GLBs have independently named landing_gear_* nodes.
 * Pre-V10.6 aircraft are supported best-effort through wheelSpinners.
 * A changed GLB scene is rediscovered after the asynchronous GLTF load.
 */
export function syncLandingGear (vehicle) {
  if (vehicle.kind !== 'plane' || !vehicle.modelHolder) return
  const model = vehicle.modelHolder.children.find(
    child => child.name?.startsWith('Mandalay_V10_GLTF_')
  ) || vehicle.modelHolder
  if (vehicle.__v106GearModel !== model) {
    const nodes = []
    model.traverse(child => {
      if (child.name?.startsWith('landing_gear_')) nodes.push(child)
    })
    vehicle.__v106GearModel = model
    vehicle.__v106GearNodes = nodes
  }
  const extended = (vehicle.alt || 0) < FLIGHT_RULES.gearAltitude
  for (const gear of vehicle.__v106GearNodes || []) gear.visible = extended
  // Older procedural aircraft have separately constructed wheel groups.
  for (const wheel of vehicle.wheelSpinners || []) wheel.visible = extended
  vehicle.gearExtended = extended
  vehicle.gearVisualSupported = (vehicle.__v106GearNodes || []).length > 0 ||
    (vehicle.wheelSpinners || []).length > 0
}
