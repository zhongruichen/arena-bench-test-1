import { MAP, ROADS } from './data.mjs';
import { terrainGrid } from './terrain-grid.mjs';

const cols = MAP.width / MAP.cell;
const rows = MAP.height / MAP.cell;
const count = cols * rows;
const weights = [Infinity, 1, 1.23, 1.43, 1.9, 2.85];
const step = MAP.cell;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nodeAt = (x, y) => clamp(Math.floor(y / step), 0, rows - 1) * cols + clamp(Math.floor(x / step), 0, cols - 1);
const centerOf = n => ({ x: ((n % cols) + .5) * step, y: (Math.floor(n / cols) + .5) * step });
const terrain = new Uint8Array(terrainGrid.join('').split('').map(Number));
const road = new Uint8Array(count);
for (const line of ROADS) for (let i = 1; i < line.length; i++) {
  const [x, y] = line[i - 1], [u, v] = line[i];
  const k = Math.ceil(Math.hypot(u - x, v - y) / 5);
  for (let j = 0; j <= k; j++) road[nodeAt(x + (u - x) * j / k, y + (v - y) * j / k)] = 1;
}
const cost = n => terrain[n] === 0 ? Infinity : road[n] ? .74 : weights[terrain[n]];
export const terrainCost = ({ x, y }) => cost(nodeAt(x, y));
export const canStand = p => {
  const { x, y }=p ?? {};
  return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < MAP.width && y < MAP.height && terrain[nodeAt(x, y)] > 0;
};

/** Cost-weighted A*. Reject diagonals across two coast cells instead of teleporting over water. */
export function routeBetween(from, to) {
  if (!canStand(from) || !canStand(to)) return null;
  const start = nodeAt(from.x, from.y), end = nodeAt(to.x, to.y);
  const destination = { x: to.x, y: to.y };
  if (start === end) return [destination];
  const best = new Float64Array(count).fill(Infinity);
  const guessed = new Float64Array(count).fill(Infinity);
  const parent = new Int16Array(count).fill(-1);
  const open = new Set([start]);
  best[start] = 0;
  const endCenter = centerOf(end);
  const heuristic = n => distance(centerOf(n), endCenter) * .74 / step;
  guessed[start] = heuristic(start);
  while (open.size) {
    let n = -1, minimum = Infinity;
    for (const queued of open) if (guessed[queued] < minimum) { n = queued; minimum = guessed[n]; }
    if (n === end) {
      const points = [];
      for (let at = end; at !== start; at = parent[at]) points.push(centerOf(at));
      points.reverse();
      // Keep intermediate coast-safe segment geometry, and only simplify straight runs.
      const reduced = points.filter((p, i) => i === 0 || i === points.length - 1 ||
        (p.x - points[i - 1].x) !== (points[i + 1].x - p.x) || (p.y - points[i - 1].y) !== (points[i + 1].y - p.y));
      if (distance(reduced.at(-1), destination) > .001) reduced.push(destination);
      return reduced;
    }
    open.delete(n);
    const x = n % cols, y = Math.floor(n / cols);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const neighbor = ny * cols + nx;
      if (!terrain[neighbor] || (dx && dy && (!terrain[n + dx] || !terrain[n + dy * cols]))) continue;
      const candidate = best[n] + (cost(n) + cost(neighbor)) * .5 * (dx && dy ? Math.SQRT2 : 1);
      if (candidate >= best[neighbor]) continue;
      best[neighbor] = candidate;
      guessed[neighbor] = candidate + heuristic(neighbor);
      parent[neighbor] = n;
      open.add(neighbor);
    }
  }
  return null;
}

/** Spend distance in terrain units, including the cost of every crossed grid cell. */
export function advanceAlong(position, waypoints, travel) {
  while (waypoints.length && travel > 1e-6) {
    const next = waypoints[0];
    const d = distance(position, next);
    if (d < .001) { Object.assign(position, next); waypoints.shift(); continue; }
    const costHere = terrainCost(position);
    const delta = Math.min(step / 4, d, travel / (Number.isFinite(costHere) ? costHere : 2));
    position.x += (next.x - position.x) * delta / d;
    position.y += (next.y - position.y) * delta / d;
    travel -= delta * (Number.isFinite(costHere) ? costHere : 2);
    if (delta >= d - 1e-6) { Object.assign(position, next); waypoints.shift(); }
  }
  return waypoints.length === 0;
}
