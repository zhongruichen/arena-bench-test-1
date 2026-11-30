export const FIELD_LIMIT = 106;
export const KEEP = Object.freeze({ front: 24, back: 68, half: 24, gate: 5, height: 7 });
export const clampValue = (v, a, b) => Math.max(a, Math.min(b, v));
export const mixValue = (a, b, t) => a + (b - a) * t;
export const ease = v => { const t = clampValue(v, 0, 1); return t * t * (3 - 2 * t); };
export const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const distanceSq = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const heading = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const riverCenter = z => -48 + Math.sin(z * .077) * 7 + Math.sin(z * .024) * 11;
export const BRIDGE = Object.freeze({ z:1.7, x:riverCenter(1.7), span:7, width:2.18, approach:9.8, deck:-.226 });
export const onBridge = (x,z) => Math.abs(x-BRIDGE.x)<BRIDGE.approach && Math.abs(z-BRIDGE.z)<BRIDGE.width;

export function seedRandom(seed) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296; };
}

/** Continuous height field shared by movement, projectiles and both renderers. */
export function fieldHeight(x, z, kind) {
  const rolling = 1.5 * Math.sin(x * .034 + z * .015) + 1.25 * Math.cos(z * .046 - x * .026) + .6 * Math.sin(x * .12 + z * .067);
  const distant = ease((Math.hypot(x * .92, z) - 65) / 138) * (
    16 + 10 * Math.sin(x * .021 + z * .012) + 7.3 * Math.cos(z * .032 - x * .047));
  if (kind === 'siege') {
    const courtyard = (1 - ease((Math.abs(x) - 21) / 21)) * (1 - ease((Math.abs(z - 43) - 26) / 18));
    return mixValue(rolling + distant, 1.15, courtyard);
  }
  if (kind === 'raid') {
    const bank = ease((Math.abs(x - riverCenter(z)) - 2.4) / 7.5);
    return mixValue(-2.45 + .05 * Math.sin(z * .08), rolling + distant, bank);
  }
  return rolling + distant;
}

// Walkable geometry includes the timber deck and its slopes, but the riverbed
// remains unchanged in the terrain mesh so both water and bridge stay visible.
export function walkHeight(x,z,kind) {
  const ground=fieldHeight(x,z,kind);
  if(kind!=='raid'||!onBridge(x,z))return ground;
  const dx=Math.abs(x-BRIDGE.x);
  if(dx<=BRIDGE.span)return Math.max(ground,BRIDGE.deck);
  const edge=fieldHeight(BRIDGE.x+Math.sign(x-BRIDGE.x)*BRIDGE.approach,z,kind)+.06;
  return Math.max(ground,mixValue(BRIDGE.deck,edge,(dx-BRIDGE.span)/(BRIDGE.approach-BRIDGE.span)));
}

export function keepWall(x, z, pad = .45) {
  const { front, back, half, gate } = KEEP;
  if (Math.abs(z - front) < 1.15 + pad && Math.abs(x) < half + pad && Math.abs(x) > gate - pad) return true;
  if (Math.abs(z - back) < 1.15 + pad && Math.abs(x) < half + pad) return true;
  if (Math.abs(Math.abs(x) - half) < 1.15 + pad && z > front - pad && z < back + pad) return true;
  return false;
}

export const inKeep = ({ x, z }) => Math.abs(x) < KEEP.half && z > KEEP.front && z < KEEP.back;

export function moveActor(actor, dx, dz, kind) {
  const nx = clampValue(actor.x + dx, -FIELD_LIMIT, FIELD_LIMIT);
  const nz = clampValue(actor.z + dz, -FIELD_LIMIT, FIELD_LIMIT);
  if (kind !== 'siege' || !keepWall(nx, actor.z)) actor.x = nx;
  if (kind !== 'siege' || !keepWall(actor.x, nz)) actor.z = nz;
}

export function combatWaypoint(a, b, kind) {
  if (kind !== 'siege' || inKeep(a) === inKeep(b)) return b;
  if (Math.abs(a.x) < KEEP.gate - 1.2 && Math.abs(a.z - KEEP.front) < 3.2) return { x: 0, z: KEEP.front + (inKeep(b) ? 5 : -5) };
  return { x: 0, z: KEEP.front + (inKeep(a) ? 2.2 : -2.2) };
}

export function lineClear(a, b, kind) {
  if (kind !== 'siege') return true;
  const samples = Math.max(1,Math.ceil(Math.sqrt(distanceSq(a, b)) / 1.7));
  for (let i = 0; i <= samples; i++) if (keepWall(mixValue(a.x, b.x, i / samples), mixValue(a.z, b.z, i / samples), 0)) return false;
  return true;
}
