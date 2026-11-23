/**
 * Mandalay Life Game — Shan Yoma Mountain Expansion Configuration
 * All key terrain, road, vegetation, and landmark parameters live here so
 * generation remains deterministic and easily tunable.
 */
export const SHAN_YOMA_CONFIG = Object.freeze({
  seed: 0x5348414e,
  heightMultiplier: 1.0,
  ridgeScale: 0.0024,
  roadWidth: 8.6,
  roadHalfWidth: 4.3,
  dirtRoadWidth: 5.0,
  dirtRoadHalfWidth: 2.5,
  maxRoadGrade: 0.115,
  roadCurveSamples: 320,
  dirtRoadSamples: 120,
  vegetationDensity: 1.0,
  terrainSegmentsDesktop: Object.freeze({ x: 112, z: 220 }),
  terrainSegmentsMobile: Object.freeze({ x: 68, z: 132 }),
  fogDensityClear: 0.00072,
  fogDensityNight: 0.00095,
  bounds: Object.freeze({
    minX: 932,
    maxX: 1300,
    minZ: -980,
    maxZ: 720
  }),
  landmarks: Object.freeze({
    entrance: Object.freeze({
      x: 936,
      y: 0,
      z: 288,
      name: 'Shan Yoma Entrance'
    }),
    village: Object.freeze({
      x: 996,
      y: 14,
      z: 46,
      radius: 46,
      name: 'Shan Valley Village'
    }),
    teaShop: Object.freeze({
      x: 1172,
      y: 54,
      z: -225,
      radius: 22,
      name: 'Shan Yoma Tea Shop'
    }),
    cliffPass: Object.freeze({
      x: 1152,
      y: 80,
      z: -485,
      name: 'Shan Yoma Cliff Pass'
    }),
    summitViewpoint: Object.freeze({
      x: 1196,
      y: 110,
      z: -805,
      radius: 26,
      name: 'Shan Yoma Summit Viewpoint'
    }),
    summitPeak: Object.freeze({
      x: 1242,
      y: 128,
      z: -862
    })
  })
})
