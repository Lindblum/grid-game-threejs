// One drawing pass's blocks. The World keeps a batch per pass (solid, clouds, Crystal, Water):
// each is an InstancedMesh holding only that pass's blocks, so no pass spends time on the
// others' (they used to share one instance list, and every pass ran its vertex shader over
// every block, throwing away the ones it didn't draw). A block's `batch` is the one it's in
// and its `index` its instance there.
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _c = new THREE.Color();

/** Per-instance attributes a batch keeps, and their sizes (see World and the block shader). */
const INSTANCE_ATTRIBUTES = { blockStyle: 4, blockMerged: 1, blockSmooth: 1, blockSeeThrough: 1, blockTexOrigin: 3 };

/** flushMatrices: touched instances this close (or closer) go up as one stretch… */
const MERGE_GAP = 32;
/** …and past this many stretches the whole matrix buffer goes up instead. */
const MAX_RANGES = 64;

/**
 * Draws geometry `g` twice, each draw its own group: first with material 0 (a depth-only
 * pre-pass), then material 1. Within one object three.js draws the groups in order (they tie in
 * every sort key, and the sort is stable). Counts are Infinity: clamped to the index count, so
 * a rebuilt index needs no new groups.
 */
export function addDepthPrePass(g) {
  g.clearGroups();
  g.addGroup(0, Infinity, 0);
  g.addGroup(0, Infinity, 1);
}

export class BlockBatch {
  /**
   * `baseGeometry`: the block's shape and per-vertex data (shared by every batch);
   * `material`: this pass's material. `name` names the mesh; `renderOrder` places it among
   * the see-through passes. `depthMaterial`: a depth-only pre-pass the mesh draws first (its
   * own geometry group; e.g. the clouds' cloudDepth), so the see-through colour pass blends only
   * the nearest surface.
   */
  constructor(parent, baseGeometry, material, name, { renderOrder = 0, initialCapacity = 256, depthMaterial = null } = {}) {
    this.parent = parent;
    this.baseGeometry = baseGeometry;
    this.material = material;
    this.depthMaterial = depthMaterial;
    this.name = name;
    this.renderOrder = renderOrder;
    this.blocks = []; // instance index -> block
    this._touched = []; // instances whose matrix changed since the last flushMatrices
    this._settled = false; // an animation ended: the bounds are redone
    this._full = false; // dirty() since the last flushMatrices: every buffer goes up whole
    this.capacity = 0;
    this.mesh = null;
    this.depthMesh = null; // a depth prepass (material.userData.depthMaterial: blocks.js transparency 'prepass'), drawn just before
    this.geometry = null;
    this._allocate(initialCapacity);
  }

  get count() {
    return this.blocks.length;
  }

  /** (Re)builds the mesh and its instance buffers with room for `capacity` blocks, keeping the current ones. */
  _allocate(capacity) {
    const old = this.mesh, oldGeometry = this.geometry;
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(this.baseGeometry.attributes)) g.setAttribute(name, attr); // shared, uploaded once
    if (this.baseGeometry.index) g.setIndex(this.baseGeometry.index); // (the block's triangles: indexed, see createBlockGeometry)
    g.boundingSphere = this.baseGeometry.boundingSphere;
    g.boundingBox = this.baseGeometry.boundingBox;
    for (const [name, size] of Object.entries(INSTANCE_ATTRIBUTES)) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      if (oldGeometry) a.array.set(oldGeometry.getAttribute(name).array.subarray(0, this.blocks.length * size));
      g.setAttribute(name, a);
    }
    if (this.depthMaterial) addDepthPrePass(g);
    const mesh = new THREE.InstancedMesh(g, this.depthMaterial ? [this.depthMaterial, this.material] : this.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, _c.set('#ffffff')); // make sure the colour buffer exists
    mesh.frustumCulled = false;
    mesh.name = this.name;
    mesh.renderOrder = this.renderOrder;
    mesh.userData.batch = this; // picking: hit.object -> batch, hit.instanceId -> block
    const depthMaterial = this.material.userData.depthMaterial;
    if (this.depthMesh) {
      this.parent.remove(this.depthMesh);
      this.depthMesh.dispose();
      this.depthMesh = null;
    }
    if (depthMaterial) {
      // the same instances (shared buffers), drawn depth only, just before this pass
      const d = new THREE.InstancedMesh(g, depthMaterial, capacity);
      d.instanceMatrix = mesh.instanceMatrix;
      d.instanceColor = mesh.instanceColor;
      d.frustumCulled = false;
      d.name = `${this.name}-depth`;
      d.renderOrder = this.renderOrder - 0.5;
      d.raycast = () => { }; // picking uses the mesh itself
      this.depthMesh = d;
    }
    if (old) {
      for (let i = 0; i < this.blocks.length; i++) {
        old.getMatrixAt(i, _m);
        mesh.setMatrixAt(i, _m);
        old.getColorAt(i, _c);
        mesh.setColorAt(i, _c);
      }
      this.parent.remove(old);
      old.dispose();
      oldGeometry.dispose(); // (the shared attributes stay alive in the new geometry)
    }
    this.parent.add(mesh);
    if (this.depthMesh) this.parent.add(this.depthMesh);
    this.mesh = mesh;
    this.geometry = g;
    this.capacity = capacity;
    this._setCount(this.blocks.length);
    this.dirty();
  }

  /** Adds `block` as the last instance (its data is written by the World); sets b.batch / b.index. */
  add(block) {
    if (this.blocks.length >= this.capacity) this._allocate(this.capacity * 2);
    block.batch = this;
    block.index = this.blocks.length;
    this.blocks.push(block);
    this._setCount(this.blocks.length);
    this.attr('blockSeeThrough').setX(block.index, 0); // (a slot may keep a removed block's flag; World.setSeeThrough sets it)
  }

  /** Removes `block`: the last instance moves into its slot (all its instance data with it). */
  remove(block) {
    const last = this.blocks.length - 1;
    if (block.index !== last) {
      const lb = this.blocks[last];
      this.mesh.getMatrixAt(last, _m);
      this.mesh.setMatrixAt(block.index, _m);
      this.mesh.getColorAt(last, _c);
      this.mesh.setColorAt(block.index, _c);
      for (const [name, size] of Object.entries(INSTANCE_ATTRIBUTES)) {
        const arr = this.geometry.getAttribute(name).array;
        arr.copyWithin(block.index * size, last * size, last * size + size);
      }
      lb.index = block.index;
      this.blocks[block.index] = lb;
    }
    this.blocks.pop();
    this._setCount(this.blocks.length);
    delete block.batch;
  }

  /** A new block shape (another grid mode): the mesh is rebuilt around it. Call with no blocks in. */
  setBaseGeometry(baseGeometry) {
    this.baseGeometry = baseGeometry;
    this._allocate(this.capacity);
  }

  clear() {
    this.blocks.length = 0;
    this._setCount(0);
    this.dirty();
  }

  _setCount(n) {
    this.mesh.count = n;
    if (this.depthMesh) this.depthMesh.count = n;
  }

  attr(name) {
    return this.geometry.getAttribute(name);
  }

  /**
   * Instance `index`'s matrix changed (a slide, a block growing in or shrinking away): only the
   * stretches of the matrix buffer holding such instances are sent (flushMatrices), not every
   * buffer of the batch. `settled`: its animation ended, so the bounds (picking) are redone.
   */
  touchMatrix(index, settled = false) {
    this._touched.push(index);
    if (settled) this._settled = true;
  }

  /**
   * Sends the matrices touched since the last call (touchMatrix), as few stretches as cover them
   * (nearby ones merged); called once per frame, before drawing. After a dirty() the whole buffer
   * goes up anyway.
   */
  flushMatrices() {
    const touched = this._touched;
    if (!touched.length && !this._settled) return void (this._full = false);
    if (this._settled) {
      this.mesh.boundingSphere = null;
      this.mesh.boundingBox = null;
      this._settled = false;
    }
    const attr = this.mesh.instanceMatrix;
    if (this._full) {
      // dirty() since the last flush: it all goes up whole (again, if a frame drew it meanwhile)
      this._full = false;
      touched.length = 0;
      attr.clearUpdateRanges();
      attr.needsUpdate = true;
      return;
    }
    if (!touched.length) return;
    touched.sort((a, b) => a - b);
    const ranges = [];
    let start = touched[0], end = start;
    for (let i = 1; i < touched.length; i++) {
      const k = touched[i];
      if (k - end > MERGE_GAP) {
        ranges.push(start, end);
        start = k;
      }
      end = k;
    }
    ranges.push(start, end);
    touched.length = 0;
    attr.needsUpdate = true;
    // scattered all over (or stretches piling up unsent, the mesh not drawn): the whole buffer at once
    if (ranges.length / 2 + attr.updateRanges.length > MAX_RANGES) return void attr.clearUpdateRanges();
    for (let i = 0; i < ranges.length; i += 2) attr.addUpdateRange(ranges[i] * 16, (ranges[i + 1] - ranges[i] + 1) * 16);
  }

  /** Marks the instance data for upload, and the bounds for recomputing (picking). */
  dirty() {
    this._full = true;
    this.mesh.instanceMatrix.clearUpdateRanges(); // (all of it)
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    for (const name of Object.keys(INSTANCE_ATTRIBUTES)) this.geometry.getAttribute(name).needsUpdate = true;
    this.mesh.boundingSphere = null;
    this.mesh.boundingBox = null;
  }
}
