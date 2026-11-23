/**
 * Deterministic seeded PRNG, 2D gradient noise, fBM, and ridge noise
 * for reproducible Shan Yoma mountain terrain and vegetation placement.
 */
export function seededRng (seed = 0x5348414e) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function smoothstep (edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)))
  return t * t * (3 - 2 * t)
}

function hash2 (ix, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

function gradDot (ix, iz, fx, fz, seed) {
  const h = hash2(ix, iz, seed) & 7
  switch (h) {
    case 0: return fx + fz
    case 1: return -fx + fz
    case 2: return fx - fz
    case 3: return -fx - fz
    case 4: return fx
    case 5: return -fx
    case 6: return fz
    default: return -fz
  }
}

export function noise2D (x, z, seed = 1) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz

  // Quintic Hermite fade curve (C2 continuous)
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10)

  const n00 = gradDot(ix, iz, fx, fz, seed)
  const n10 = gradDot(ix + 1, iz, fx - 1, fz, seed)
  const n01 = gradDot(ix, iz + 1, fx, fz - 1, seed)
  const n11 = gradDot(ix + 1, iz + 1, fx - 1, fz - 1, seed)

  const nx0 = n00 + (n10 - n00) * ux
  const nx1 = n01 + (n11 - n01) * ux
  return (nx0 + (nx1 - nx0) * uz) * 0.7071
}

export function fbm2D (x, z, octaves = 5, lacunarity = 2.05, gain = 0.5, seed = 1) {
  let amp = 0.5
  let freq = 1.0
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, z * freq, seed + i * 97)
    norm += amp
    amp *= gain
    freq *= lacunarity
  }
  return norm > 0 ? sum / norm : 0
}

export function ridged2D (x, z, octaves = 4, lacunarity = 2.1, gain = 0.52, seed = 7) {
  let amp = 0.5
  let freq = 1.0
  let sum = 0
  let norm = 0
  let weight = 1.0
  for (let i = 0; i < octaves; i++) {
    const n = 1.0 - Math.abs(noise2D(x * freq, z * freq, seed + i * 131))
    const ridge = n * n * weight
    weight = Math.max(0.15, Math.min(1.0, ridge * 1.65))
    sum += ridge * amp
    norm += amp
    amp *= gain
    freq *= lacunarity
  }
  return norm > 0 ? sum / norm : 0
}
