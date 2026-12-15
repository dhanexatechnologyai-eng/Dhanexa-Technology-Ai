export type OrbitTrackId = 'A' | 'B';
export type OrbitCardTheme = 'cyan' | 'emerald' | 'amber' | 'indigo';

export interface OrbitGeometry {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface OrbitCardSpec {
  id: string;
  track: OrbitTrackId;
  theme: OrbitCardTheme;
  tiltDeg: number;
  direction: 1 | -1;
  initialAngleRad: number;
  periodSeconds: number;
  title: string;
  subtitle: string;
  ariaLabel: string;
  iconKey: 'fingerprint' | 'message' | 'odia' | 'graduation';
}

export const ORBIT_A_TILT_DEG = 28;
export const ORBIT_B_TILT_DEG = -28;
export const ORBIT_RX_RATIO = 0.4;
export const ORBIT_RY_RATIO = 0.21;

export const HERO_ORBIT_CARDS: readonly OrbitCardSpec[] = [
  {
    id: 'biometric-rfid',
    track: 'A',
    theme: 'cyan',
    tiltDeg: ORBIT_A_TILT_DEG,
    direction: 1,
    initialAngleRad: 0,
    periodSeconds: 29,
    title: 'Biometric & RFID',
    subtitle: 'Smart attendance',
    ariaLabel: 'Biometric & RFID — Smart attendance',
    iconKey: 'fingerprint',
  },
  {
    id: 'whatsapp-alerts',
    track: 'B',
    theme: 'emerald',
    tiltDeg: ORBIT_B_TILT_DEG,
    direction: -1,
    initialAngleRad: 0,
    periodSeconds: 35,
    title: 'WhatsApp Alerts',
    subtitle: 'Bilingual parent updates',
    ariaLabel: 'WhatsApp Alerts — Bilingual parent updates',
    iconKey: 'message',
  },
  {
    id: 'odia-language-ai',
    track: 'A',
    theme: 'indigo',
    tiltDeg: ORBIT_A_TILT_DEG,
    direction: 1,
    initialAngleRad: Math.PI,
    periodSeconds: 29,
    title: 'Odia Language AI',
    subtitle: 'ShristiAI assistant',
    ariaLabel: 'Odia Language AI — ShristiAI assistant',
    iconKey: 'odia',
  },
  {
    id: 'college-erp',
    track: 'B',
    theme: 'amber',
    tiltDeg: ORBIT_B_TILT_DEG,
    direction: -1,
    initialAngleRad: Math.PI,
    periodSeconds: 35,
    title: 'College ERP',
    subtitle: 'No proxy attendance',
    ariaLabel: 'College ERP — No proxy attendance',
    iconKey: 'graduation',
  },
] as const;

export function computeOrbitGeometry(stageWidth: number, stageHeight: number): OrbitGeometry {
  const safeW = Math.max(0, Number.isFinite(stageWidth) ? stageWidth : 0);
  const safeH = Math.max(0, Number.isFinite(stageHeight) ? stageHeight : 0);
  return {
    cx: safeW / 2,
    cy: safeH / 2,
    rx: safeW * ORBIT_RX_RATIO,
    ry: safeH * ORBIT_RY_RATIO,
  };
}

export function computeTiltedEllipsePoint(params: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angleRad: number;
  tiltDeg: number;
}): { x: number; y: number } {
  const { cx, cy, rx, ry, angleRad, tiltDeg } = params;
  const localX = rx * Math.cos(angleRad);
  const localY = ry * Math.sin(angleRad);
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const cosTilt = Math.cos(tiltRad);
  const sinTilt = Math.sin(tiltRad);

  return {
    x: cx + localX * cosTilt - localY * sinTilt,
    y: cy + localX * sinTilt + localY * cosTilt,
  };
}

export function advanceOrbitAngle(params: {
  currentAngleRad: number;
  deltaSeconds: number;
  periodSeconds: number;
  direction: 1 | -1;
  paused: boolean;
}): number {
  const { currentAngleRad, deltaSeconds, periodSeconds, direction, paused } = params;
  if (paused || deltaSeconds <= 0 || periodSeconds <= 0) {
    return currentAngleRad;
  }
  const angularVelocity = (2 * Math.PI) / periodSeconds;
  const next = currentAngleRad + direction * angularVelocity * deltaSeconds;
  const twoPi = 2 * Math.PI;
  return ((next % twoPi) + twoPi) % twoPi;
}
