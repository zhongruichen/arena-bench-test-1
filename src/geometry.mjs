// Small geometry toolkit: indexed data is expanded when meshes are authored. Draw-time
// batches share one interleaved position/normal/color/material stream (40 bytes per vertex).
export const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit3 = a => { const d = Math.hypot(...a) || 1; return a.map(v => v / d); };
export const color3 = hex => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
const WHITE = [1, 1, 1];

export class MeshBuilder {
  constructor() { this.values = []; }
  vertex(p, n, c, m) { this.values.push(...p, ...n, ...c, m); }
  tri(a, b, c, color = WHITE, material = 0, normals = null, colors = null) {
    const n = normals || Array(3).fill(unit3(cross3(sub3(b, a), sub3(c, a))));
    this.vertex(a, n[0], colors?.[0] ?? color, material);
    this.vertex(b, n[1], colors?.[1] ?? color, material);
    this.vertex(c, n[2], colors?.[2] ?? color, material);
    return this;
  }
  quad(a, b, c, d, color, material, normals = null) {
    this.tri(a,b,c,color,material,normals && [normals[0],normals[1],normals[2]]);
    this.tri(a,c,d,color,material,normals && [normals[0],normals[2],normals[3]]);
    return this;
  }
  baked() { return Float32Array.from(this.values); }
}

export function boxMesh(color = WHITE, material = 0) {
  const b = new MeshBuilder();
  const a = [-1,-1,-1], c = [1,-1,1], e = [-1,1,-1], g = [1,1,1];
  const v = [a,[1,-1,-1],c,[-1,-1,1],e,[1,1,-1],g,[-1,1,1]];
  for (const [i,j,k,l] of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]]) b.quad(v[i],v[j],v[k],v[l],color,material);
  return b.baked();
}

/** Lathe profile: each row is [height, radius, optional local forward offset]. */
export function latheMesh(profile, sides = 8, color = WHITE, material = 0, smooth = false) {
  const mesh = new MeshBuilder();
  const point = (row, a) => [Math.sin(a) * row[1], row[0], Math.cos(a) * row[1] + (row[2] ?? 0)];
  for (let ring = 1; ring < profile.length; ring++) {
    const lower = profile[ring - 1], upper = profile[ring];
    for (let i = 0; i < sides; i++) {
      const a = i * Math.PI * 2 / sides, b = (i + 1) * Math.PI * 2 / sides;
      const A = point(lower,a), B = point(lower,b), C = point(upper,b), D = point(upper,a);
      const rise = upper[0] - lower[0], slope = lower[1] - upper[1];
      const nA = unit3([Math.sin(a) * rise,slope,Math.cos(a) * rise]);
      const nB = unit3([Math.sin(b) * rise,slope,Math.cos(b) * rise]);
      if (lower[1] > 0 && upper[1] > 0) mesh.quad(A,B,C,D,color,material,smooth && [nA,nB,nB,nA]);
      else if (lower[1] > 0) mesh.tri(A,B,C,color,material,smooth && [nA,nB,nB]);
      else if (upper[1] > 0) mesh.tri(A,C,D,color,material,smooth && [nA,nB,nA]);
    }
  }
  return mesh.baked();
}

export class MeshBatch {
  constructor(vertices = 8192) { this.data = new Float32Array(vertices * 10); this.length = 0; }
  reset() { this.length = 0; }
  add(source, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1, tint = WHITE, overrideMaterial = -1) {
    if (this.length + source.length > this.data.length) {
      const next = new Float32Array(Math.max(this.data.length * 2, this.length + source.length));
      next.set(this.data.subarray(0,this.length)); this.data = next;
    }
    const cy = Math.cos(yaw), si = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    // R_y * R_x * R_z. Normals use reciprocal scale to remain valid on nonuniform limbs.
    const m00 = cy * cr + si * sp * sr, m01 = -cy * sr + si * sp * cr, m02 = si * cp;
    const m10 = cp * sr, m11 = cp * cr, m12 = -sp;
    const m20 = -si * cr + cy * sp * sr, m21 = si * sr + cy * sp * cr, m22 = cy * cp;
    const d = this.data;
    let at = this.length;
    for (let i = 0; i < source.length; i += 10) {
      const u = source[i] * sx, v = source[i+1] * sy, w = source[i+2] * sz;
      const a = source[i+3] / sx, b = source[i+4] / sy, c = source[i+5] / sz;
      d[at++] = x + m00 * u + m01 * v + m02 * w;
      d[at++] = y + m10 * u + m11 * v + m12 * w;
      d[at++] = z + m20 * u + m21 * v + m22 * w;
      d[at++] = m00 * a + m01 * b + m02 * c;
      d[at++] = m10 * a + m11 * b + m12 * c;
      d[at++] = m20 * a + m21 * b + m22 * c;
      d[at++] = source[i+6] * tint[0]; d[at++] = source[i+7] * tint[1]; d[at++] = source[i+8] * tint[2];
      d[at++] = overrideMaterial < 0 ? source[i+9] : overrideMaterial;
    }
    this.length = at;
  }
  buffer() { return this.data.subarray(0, this.length); }
}

export function cameraMatrix(camera, aspect) {
  const { eye, right, up, forward, tangent } = camera;
  const n = .12, f = 420;
  const depth = (f + n) / (f - n), offset = (-2 * f * n) / (f - n);
  const sx = 1 / (tangent * aspect), sy = 1 / tangent;
  const col = i => [right[i] * sx, up[i] * sy, forward[i] * depth, forward[i]];
  return new Float32Array([...col(0),...col(1),...col(2),-dot3(right,eye)*sx,-dot3(up,eye)*sy,-dot3(forward,eye)*depth+offset,-dot3(forward,eye)]);
}
