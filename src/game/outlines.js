// The Select tool's outlines, as physics-sandbox-threejs's (its Scene.jsx, wireAt in shapes.js): the creature
// pointed at in blue, the selected ones in yellow, solid lines OUTLINE.px wide on the screen where they can be
// seen: a body's outline as the camera sees it, and the edges on its near side of 121° or sharper.
//
// A body's surface is, in Rendering: Blocky, its cells' faces (those between two of its cells left out), where
// they're drawn just now; in Smooth, its cluster body's mesh as posed (rounded: only its outline shows).
import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { GRID } from './lattice.js';

export const OUTLINE = Object.freeze({ target: '#5aa0ff', selected: '#ffd400', px: 3 }); // (blue: the menus' focus blue)
const SHARP_COS = Math.cos(THREE.MathUtils.degToRad(59)); // between two faces' normals: a 121° edge (a hexagon's 120° corners counted sharp)
const WELD_CM = 0.01; // corners this near each other are one

/** Welds points as they come: `of(x, y, z)` -> its number (cm, within 100 of the first one). */
function welder() {
  const ids = new Map();
  let o = null;
  const q = (v) => Math.round(v / WELD_CM) + 1e4;
  return (x, y, z) => {
    o ??= [x, y, z];
    const key = (q(x - o[0]) * 2e4 + q(y - o[1])) * 2e4 + q(z - o[2]);
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    return id;
  };
}

const _p = new THREE.Vector3();

/**
 * A blocky body's edges, from its cells' centres `at` (cm): { ends: [ax, ay, az, bx, by, bz], normals: [the outer
 * faces' that meet there] }, relative to the first cell.
 */
function cellEdges(at) {
  const weld = welder(), edges = new Map(), o = at[0];
  for (const c of at) {
    for (const f of GRID.cmFaces) {
      _p.copy(f.center).multiplyScalar(2).add(c); // (the cell across it)
      if (at.some((b) => b !== c && b.distanceToSquared(_p) < WELD_CM * WELD_CM)) continue; // (inside the body)
      const verts = f.verts.map((v) => [v.x + c.x - o.x, v.y + c.y - o.y, v.z + c.z - o.z]);
      const ids = verts.map((v) => weld(...v));
      ids.forEach((a, i) => {
        const k = (i + 1) % ids.length, b = ids[k];
        const key = a < b ? a * 1e6 + b : b * 1e6 + a;
        const e = edges.get(key);
        if (e) e.normals.push(f.normal);
        else edges.set(key, { ends: [...verts[i], ...verts[k]], normals: [f.normal] });
      });
    }
  }
  return [...edges.values()];
}

/** A smooth body's triangles and the edges two of them share, by its geometry's vertices: it bends, these stay. */
function meshEdges(g) {
  const pos = g.getAttribute('position').array, index = g.index?.array, count = index ? index.length : pos.length / 3;
  const weld = welder(), tris = [], edges = new Map();
  const at = (i) => (index ? index[i] : i);
  for (let t = 0; t + 2 < count; t += 3) {
    const v = [at(t), at(t + 1), at(t + 2)], ids = v.map((i) => weld(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
    if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) continue;
    const n = tris.length / 3;
    tris.push(...v);
    for (let i = 0; i < 3; i++) {
      const k = (i + 1) % 3, a = ids[i], b = ids[k], key = a < b ? a * 1e6 + b : b * 1e6 + a;
      const e = edges.get(key);
      if (e) e.t.push(n);
      else edges.set(key, { a: v[i], b: v[k], t: [n] });
    }
  }
  return { tris, edges: [...edges.values()].filter((e) => e.t.length === 2), near: new Uint8Array(tris.length / 3), n: new Float32Array(tris.length) };
}

/** Screen-width lines in `color` (three's fat lines), drawn after the solid blocks and before the
 * see-through ones (so Fog and Water in front tint them, as they do the creature), hidden where something solid's in front. */
class Lines {
  constructor(parent, color) {
    this.geometry = new LineSegmentsGeometry();
    this.material = new LineMaterial({ color, linewidth: OUTLINE.px, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new LineSegments2(this.geometry, this.material);
    this.mesh.name = 'creature-outline';
    this.mesh.renderOrder = 0.25;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
    parent.add(this.mesh);
    this.buffer = null;
  }

  /** Shows segments `points` (6 numbers each: its ends, cm); none, hidden. */
  show(points) {
    this.mesh.visible = points.length > 0;
    if (!points.length) return;
    if (!this.buffer || this.buffer.array.length < points.length) {
      this.geometry.dispose(); // (the old buffers off the GPU)
      this.buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(Math.max(points.length * 2, 1200)), 6, 1).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute('instanceStart', new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
      this.geometry.setAttribute('instanceEnd', new THREE.InterleavedBufferAttribute(this.buffer, 3, 3));
    }
    this.buffer.array.set(points);
    this.buffer.needsUpdate = true;
    this.geometry.instanceCount = points.length / 6;
  }
}

export class CreatureOutlines {
  /** `parent`: where the world is drawn (cm). */
  constructor(world, parent) {
    this.world = world;
    this.selected = new Lines(parent, OUTLINE.selected);
    this.target = new Lines(parent, OUTLINE.target);
    this._cells = new WeakMap(); // a body's first block -> { key, edges }: found again only as its cells move against each other
    this._meshes = new WeakMap(); // a smooth body's geometry -> meshEdges
  }

  /** Per frame, the camera placed: `selected` and `target` are bodies (lists of blocks), `eye` the camera (cm). */
  update(selected, target, eye, now) {
    this.selected.show(selected.flatMap((blocks) => this._seen(blocks, eye, now)));
    this.target.show(target ? this._seen(target, eye, now) : []);
  }

  _seen(blocks, eye, now) {
    const { clusterBodies } = this.world;
    const bodies = clusterBodies.enabled ? new Set(blocks.map((b) => clusterBodies.bodyOf(b)).filter(Boolean)) : null;
    return bodies?.size ? [...bodies].flatMap((body) => this._seenMesh(body.mesh.geometry, eye)) : this._seenCells(blocks, eye, now);
  }

  _seenCells(blocks, eye, now) {
    const at = blocks.map((b) => this.world.renderedPosition(b, now, new THREE.Vector3())), o = at[0];
    const key = `${GRID.id}|${at.map((p) => `${(p.x - o.x).toFixed(3)},${(p.y - o.y).toFixed(3)},${(p.z - o.z).toFixed(3)}`).join('|')}`;
    let cells = this._cells.get(blocks[0]);
    if (cells?.key !== key) this._cells.set(blocks[0], (cells = { key, edges: cellEdges(at) }));
    const out = [];
    for (const { ends: e, normals } of cells.edges) {
      const x = eye.x - o.x - (e[0] + e[3]) / 2, y = eye.y - o.y - (e[1] + e[4]) / 2, z = eye.z - o.z - (e[2] + e[5]) / 2;
      const near = normals.map((n) => n.x * x + n.y * y + n.z * z > 0);
      if (!near.includes(true)) continue; // (the far side)
      // two faces nearly flat to each other: only on the outline, one toward the eye and the other away
      if (normals.length === 2 && near[0] === near[1] && normals[0].dot(normals[1]) > SHARP_COS) continue;
      out.push(e[0] + o.x, e[1] + o.y, e[2] + o.z, e[3] + o.x, e[4] + o.y, e[5] + o.z);
    }
    return out;
  }

  _seenMesh(g, eye) {
    let m = this._meshes.get(g);
    if (!m) this._meshes.set(g, (m = meshEdges(g)));
    const p = g.getAttribute('position').array, { tris, near, n } = m;
    for (let t = 0; t < near.length; t++) {
      const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = (n[t * 3] = uy * vz - uz * vy), y = (n[t * 3 + 1] = uz * vx - ux * vz), z = (n[t * 3 + 2] = ux * vy - uy * vx);
      near[t] = x * (eye.x - p[a]) + y * (eye.y - p[a + 1]) + z * (eye.z - p[a + 2]) > 0 ? 1 : 0;
    }
    const out = [];
    for (const { a, b, t } of m.edges) {
      if (near[t[0]] === near[t[1]]) continue;
      const i = t[0] * 3, j = t[1] * 3;
      // a chain's tube folds over itself inside a tight bend: a turn sharper than 60°, or a dent (the other
      // triangle's far corner in front of this one), isn't its outline
      const dot = n[i] * n[j] + n[i + 1] * n[j + 1] + n[i + 2] * n[j + 2];
      if (dot < 0.5 * Math.hypot(n[i], n[i + 1], n[i + 2]) * Math.hypot(n[j], n[j + 1], n[j + 2])) continue;
      let front = 0;
      for (let k = 0; k < 3; k++) {
        const v = tris[j + k] * 3;
        front += n[i] * (p[v] - p[a * 3]) + n[i + 1] * (p[v + 1] - p[a * 3 + 1]) + n[i + 2] * (p[v + 2] - p[a * 3 + 2]);
      }
      if (front > 0) continue;
      out.push(p[a * 3], p[a * 3 + 1], p[a * 3 + 2], p[b * 3], p[b * 3 + 1], p[b * 3 + 2]);
    }
    return out;
  }
}
