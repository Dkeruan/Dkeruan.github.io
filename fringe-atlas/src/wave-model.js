export const DOMAIN = Object.freeze({
  minX: -5,
  maxX: 5,
  minZ: -3.3,
  maxZ: 3.3,
});

export const MODEL = Object.freeze({
  damping: 0.045,
  softening: 0.25,
  frequency: 0.19,
  heightScale: 1.18,
});

export const DEFAULT_STATE = Object.freeze({
  sourceA: Object.freeze({ x: -1.7, z: 0 }),
  sourceB: Object.freeze({ x: 1.7, z: 0 }),
  phaseDeg: 0,
  wavelength: 1.7,
  balance: 1,
  view: "surface",
});

const TAU = Math.PI * 2;

function distanceFrom(x, z, source) {
  return Math.hypot(x - source.x, z - source.z);
}

function radialAmplitude(distance, strength) {
  return strength * Math.exp(-MODEL.damping * distance) / Math.sqrt(distance + MODEL.softening);
}

export function displacementAt(x, z, state, timeSeconds) {
  const k = TAU / state.wavelength;
  const omega = TAU * MODEL.frequency;
  const phaseB = state.phaseDeg * Math.PI / 180;
  const rA = distanceFrom(x, z, state.sourceA);
  const rB = distanceFrom(x, z, state.sourceB);
  const aA = radialAmplitude(rA, 1);
  const aB = radialAmplitude(rB, state.balance);
  const wave = aA * Math.sin(k * rA - omega * timeSeconds)
    + aB * Math.sin(k * rB - omega * timeSeconds + phaseB);
  const sourceSum = 1 + state.balance;
  return wave * Math.sqrt(MODEL.softening) / sourceSum * MODEL.heightScale;
}

export function relativeIntensityAt(x, z, state) {
  const k = TAU / state.wavelength;
  const phaseB = state.phaseDeg * Math.PI / 180;
  const rA = distanceFrom(x, z, state.sourceA);
  const rB = distanceFrom(x, z, state.sourceB);
  const aA = radialAmplitude(rA, 1);
  const aB = radialAmplitude(rB, state.balance);
  const angleA = k * rA;
  const angleB = k * rB + phaseB;
  const real = aA * Math.cos(angleA) + aB * Math.cos(angleB);
  const imaginary = aA * Math.sin(angleA) + aB * Math.sin(angleB);
  const sourceSum = 1 + state.balance;
  return Math.max(0, Math.min(1, MODEL.softening * (real * real + imaginary * imaginary) / (sourceSum * sourceSum)));
}

export function clampSource(source) {
  return {
    x: Math.max(DOMAIN.minX + 0.35, Math.min(DOMAIN.maxX - 0.35, source.x)),
    z: Math.max(DOMAIN.minZ + 0.3, Math.min(DOMAIN.maxZ - 0.3, source.z)),
  };
}

export function formatCoordinate(value) {
  const fixed = Math.abs(value).toFixed(2);
  return value < -0.005 ? `−${fixed}` : value > 0.005 ? fixed : "0.00";
}

export function balanceDescription(balance) {
  if (balance >= 0.98) return "Equal source strengths · opposed waves can cancel where local amplitudes match.";
  return "Unequal source strengths · cancellation still depends on local amplitudes and phase.";
}
