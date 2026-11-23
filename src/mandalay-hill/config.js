/**
 * Mandalay Life Game — Mandalay Hill Realistic 3D Remaster Configuration
 * Authoritative coordinates, dimensions, terrain/road/vegetation budgets, and exclusion zones.
 */
export const MANDALAY_HILL_CONFIG = Object.freeze({
  seed: 0x4d48494c,
  hillHeight: 62.0,
  parkingHeight: 46.0,
  turnoutHeight: 24.5,
  balconyHeight: 59.5,
  roadWidth: 8.8,
  roadHalfWidth: 4.4,
  hairpinExtraHalfWidth: 1.1,
  maxRoadGrade: 0.105,
  roadCurveSamples: 260,
  treeDensity: 1.0,
  rockDensity: 1.0,
  terrainSegmentsDesktop: Object.freeze({ x: 120, z: 108 }),
  terrainSegmentsMobile: Object.freeze({ x: 72, z: 64 }),
  viewDistance: 2800,
  hazeDensityClear: 0.00072,
  bounds: Object.freeze({
    minX: 12,
    maxX: 368,
    minZ: -1296,
    maxZ: -966
  }),
  exclusions: Object.freeze({
    // Rectangular courtyard sanctuaries keeping nearby historic landmarks on flat y=0 lowland
    monastery: Object.freeze({ x: 283, z: -1090, halfW: 31, halfD: 21, blend: 15 }),
    kuthodaw: Object.freeze({ x: 410, z: -1094, halfW: 54, halfD: 54, blend: 16 })
  }),
  landmarks: Object.freeze({
    entrance: Object.freeze({
      x: 180,
      y: 0,
      z: -966,
      name: 'Mandalay Hill Entrance'
    }),
    arch: Object.freeze({
      x: 180,
      y: 0,
      z: -982
    }),
    turnout: Object.freeze({
      x: 82,
      y: 24.5,
      z: -1074,
      name: 'Mandalay Hill Scenic Turnout'
    }),
    parking: Object.freeze({
      x: 199,
      y: 46.0,
      z: -1162,
      w: 54,
      d: 28,
      name: 'Mandalay Hill Summit Parking'
    }),
    summit: Object.freeze({
      x: 206,
      y: 62.0,
      z: -1223,
      w: 68,
      d: 50,
      name: 'Mandalay Hill Summit Pagoda'
    }),
    balcony: Object.freeze({
      x: 252,
      y: 59.5,
      z: -1210,
      r: 14.5,
      name: 'Mandalay Hill Panoramic Viewpoint'
    }),
    telecomPeak: Object.freeze({
      x: 152,
      y: 53.0,
      z: -1258
    })
  })
})

export const MANDALAY_OVERLOOK = Object.freeze({
  x: MANDALAY_HILL_CONFIG.landmarks.parking.x,
  z: MANDALAY_HILL_CONFIG.landmarks.parking.z,
  y: MANDALAY_HILL_CONFIG.parkingHeight,
  w: MANDALAY_HILL_CONFIG.landmarks.parking.w,
  d: MANDALAY_HILL_CONFIG.landmarks.parking.d
})
