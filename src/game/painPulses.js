// Pain pulses (needs.js): a soft, blurry glow that swells out of a critter and fades: orange for
// a hunger pang, blue for a thirst pang, bluish white for a breath pang, red for hurt (a bite, or a pang with nothing left to
// take). Each follows its block while it slides, and stays where it was if the block is gone.
import * as THREE from 'three';

/** Pulse colours by kind. */
export const PULSE_COLORS = { hunger: '#ff9430', thirst: '#3a8cff', breath: '#d6ecff', hurt: '#ff2a2a', heal: '#3dff6e', glow: '#c4ff9e' }; // (each a need's Show Health meter colour) // (glow: a Glowy's light, every turn)
/** How long a pulse lasts (ms), and how wide it grows (cm across: a block is 2 cm). */
const PULSE_MS = 900;
const PULSE_FROM_CM = 2.2;
const PULSE_TO_CM = 5.5;
/** Drawn this far (cm) from the critter's centre toward the camera, so its own body doesn't hide the glow. */
const TOWARD_CAMERA_CM = 1.6;
const _cam = new THREE.Vector3();
/** Peak opacity: soft, not a flash. */
const PULSE_OPACITY = 0.8;

/** A white image (tinted per pulse) drawn by `paint(g, size)` on a size × size canvas. */
function pulseTexture(paint, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const radial = (g, size, stops) => {
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, a] of stops) r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = r;
  g.fillRect(0, 0, size, size);
};

/**
 * How a pulse looks and moves: its image (`paint`), and over its life t (0 to 1) its size (cm
 * across: `scale`), opacity (`opacity`), turn (radians: `spin`) and how far it rises (cm, away
 * from the world's centre: `rise`). PULSE_STYLE is the one the game uses; the others are
 * candidates (tools/effects.html shows them all).
 */
export const PULSE_STYLES = {
  glow: {
    name: 'Soft glow',
    note: 'a blurry dot swelling out of the critter and fading',
    paint: (g, s) => radial(g, s, [[0, 1], [0.35, 0.55], [1, 0]]),
    scale: (t) => PULSE_FROM_CM + (PULSE_TO_CM - PULSE_FROM_CM) * (1 - (1 - t) * (1 - t)), // fast out, slowing
    opacity: (t) => PULSE_OPACITY * (t < 0.2 ? t / 0.2 : ((1 - t) / 0.8) ** 1.5), // swells in quickly, then fades slowly
  },
  ring: {
    name: 'Ring',
    note: 'a thin halo spreading wide, like a ripple',
    paint: (g, s) => radial(g, s, [[0, 0], [0.55, 0], [0.74, 1], [0.84, 0.5], [1, 0]]),
    scale: (t) => 2 + 6.5 * (1 - (1 - t) ** 3),
    opacity: (t) => 0.95 * (t < 0.1 ? t / 0.1 : (1 - t) ** 1.2),
  },
  burst: {
    name: 'Burst',
    note: 'a star of rays popping out and turning as it fades',
    paint: (g, s) => {
      const c = s / 2;
      g.translate(c, c);
      for (let i = 0; i < 8; i++) {
        g.rotate(Math.PI / 4);
        const r = g.createLinearGradient(0, 0, 0, -c);
        r.addColorStop(0, 'rgba(255,255,255,1)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.beginPath();
        g.moveTo(-c * (i % 2 ? 0.06 : 0.1), 0);
        g.lineTo(0, -c * (i % 2 ? 0.7 : 1));
        g.lineTo(c * (i % 2 ? 0.06 : 0.1), 0);
        g.fill();
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      radial(g, s, [[0, 0.9], [0.25, 0.3], [0.4, 0]]);
    },
    scale: (t) => 5 * (t < 0.25 ? 0.4 + 0.8 * (t / 0.25) : 1.2 - 0.25 * ((t - 0.25) / 0.75)), // pops past full size, then settles
    opacity: (t) => 0.9 * (t < 0.08 ? t / 0.08 : (1 - t) ** 2),
    spin: (t) => t * 0.9,
  },
  rise: {
    name: 'Rise',
    note: 'a small glowing bead floating up off the critter',
    paint: (g, s) => radial(g, s, [[0, 1], [0.18, 0.9], [0.45, 0.25], [1, 0]]),
    scale: (t) => 2.6 - 0.8 * t,
    opacity: (t) => 0.95 * (t < 0.15 ? t / 0.15 : ((1 - t) / 0.85) ** 1.3),
    rise: (t) => 2.2 * (1 - (1 - t) ** 2), // (about a block up)
  },
};
/**
 * A rippling pulse made from settings (tools/effects.html's Pulse shape sliders; a shape found
 * there can be added to PULSE_STYLES as rippleStyle({ … })). Drawn by the GPU every frame, not an
 * image scaled up: concentric rings travel out from the centre (`speed` of the radius over its
 * life, `rings` across it, as sharp as `sharpness`), lit for `train` of the radius behind the
 * leading ring. Each ring's radius ripples too: `lobes` bumps round it, `wobble` deep (of the
 * gap between rings), travelling round `wobbleSpeed` turns over its life, each ring `twist` out
 * of step with the next. `rays`: spokes (angular ripples), `rayDepth` deep. `core`: a glow in the
 * middle, fading as the rings leave. `sizeCm` across; `ms` long; swelling in over `attack` of it
 * to `opacity`; turning `spin` turns and rising `riseCm`.
 */
export const PULSE_PARAMS = Object.freeze({
  rings: { label: 'Rings', min: 0.5, max: 10, step: 0.5, default: 3, unit: '', note: 'concentric ripples across the radius (radial frequency)' },
  speed: { label: 'Spread', min: 0.3, max: 2.5, step: 0.05, default: 1.2, unit: '×', note: 'how far the leading ring travels over its life (of the radius)' },
  train: { label: 'Train', min: 0.1, max: 1.5, step: 0.05, default: 0.7, unit: '', note: 'how much of the radius behind the leading ring still ripples' },
  sharpness: { label: 'Sharpness', min: 1, max: 16, step: 0.5, default: 4, unit: '×', note: '1: soft waves; higher: thin rings' },
  wobble: { label: 'Ring wobble', min: 0, max: 1.5, step: 0.05, default: 0.35, unit: '', note: "how far each ring's radius ripples (of the gap between rings)" },
  lobes: { label: 'Wobble lobes', min: 0, max: 16, step: 1, default: 5, unit: '', note: 'bumps round each ring (angular frequency of the wobble)' },
  wobbleSpeed: { label: 'Wobble travel', min: -4, max: 4, step: 0.1, default: 1, unit: ' turns', note: 'how far the bumps travel round the rings over its life' },
  twist: { label: 'Ring twist', min: 0, max: 6.3, step: 0.1, default: 1.6, unit: '', note: "how far out of step one ring's bumps are with the next's" },
  rays: { label: 'Rays', min: 0, max: 16, step: 1, default: 0, unit: '', note: 'spokes round the disc (angular ripples)' },
  rayDepth: { label: 'Ray depth', min: 0, max: 1, step: 0.05, default: 0.6, unit: '', note: 'how dark between the spokes' },
  core: { label: 'Core', min: 0, max: 1, step: 0.05, default: 0.4, unit: '', note: 'a glow in the middle, fading as the rings leave' },
  sizeCm: { label: 'Size', min: 1, max: 14, step: 0.1, default: 6, unit: ' cm', note: 'across (a block is 2 cm)' },
  ms: { label: 'Duration', min: 200, max: 3000, step: 50, default: 1100, unit: ' ms', note: 'how long it lasts' },
  attack: { label: 'Swell in', min: 0.02, max: 0.6, step: 0.01, default: 0.1, unit: '', note: 'the share of its life spent swelling in' },
  opacity: { label: 'Opacity', min: 0.1, max: 1, step: 0.05, default: 0.9, unit: '', note: 'at its brightest' },
  spin: { label: 'Spin', min: -2, max: 2, step: 0.05, default: 0, unit: ' turns', note: 'how far the whole pulse turns over its life' },
  riseCm: { label: 'Rise', min: 0, max: 5, step: 0.1, default: 0, unit: ' cm', note: 'how far it floats up off the critter' },
});
/** PULSE_PARAMS' defaults. */
export const pulseParamDefaults = () => Object.fromEntries(Object.entries(PULSE_PARAMS).map(([k, p]) => [k, p.default]));

/** The ripple, in GLSL: replaces the sprite's image lookup (its uniforms: uRipple*, set per pulse). */
const RIPPLE_GLSL = /* glsl */ `
  vec2 rd = vMapUv * 2.0 - 1.0;
  float rr = length(rd);
  float ra = atan(rd.y, rd.x);
  float rT = uRippleT;
  // each ring's radius rippling round it (a ring's bumps out of step with the next's)
  float rw = rr + uRippleWobble.x * 0.5 / uRippleA.x * sin(uRippleWobble.y * ra + 6.28318 * uRippleWobble.z * rT + uRippleWobble.w * rr * uRippleA.x);
  float front = rT * uRippleA.y;
  float wave = pow(0.5 + 0.5 * cos(6.28318 * uRippleA.x * (front - rw)), uRippleA.w);
  float lit = smoothstep(front + 0.04, front - 0.02, rw) * smoothstep(front - uRippleA.z, front - uRippleA.z * 0.4, rw);
  float ring = wave * lit * (1.0 - smoothstep(0.7, 1.0, rr)) * (1.0 - 0.4 * rr);
  if (uRippleB.x > 0.5) ring *= 1.0 - uRippleB.y * (1.0 - pow(0.5 + 0.5 * cos(uRippleB.x * ra), uRippleA.w * 0.5));
  float core = uRippleB.z > 0.0 ? pow(max(0.0, 1.0 - rr / (uRippleB.z * 0.6)), 1.5) * (1.0 - smoothstep(0.0, 0.6, rT)) : 0.0;
  diffuseColor.a *= clamp(ring + core, 0.0, 1.0);
`;
const _white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
_white.needsUpdate = true;

/** A sprite material drawing the ripple of style `look` (rippleStyle); its uniforms are on `material.userData.ripple`. */
function rippleMaterial(look, options) {
  const q = look.ripple;
  const u = {
    uRippleT: { value: 0 },
    uRippleA: { value: new THREE.Vector4(q.rings, q.speed, q.train, q.sharpness) },
    uRippleB: { value: new THREE.Vector4(q.rays, q.rayDepth, q.core, 0) },
    uRippleWobble: { value: new THREE.Vector4(q.wobble, q.lobes, q.wobbleSpeed, q.twist) },
  };
  const material = new THREE.SpriteMaterial({ ...options, map: _white });
  material.userData.ripple = u;
  material.customProgramCacheKey = () => 'pulse-ripple';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uRippleT;\nuniform vec4 uRippleA;\nuniform vec4 uRippleB;\nuniform vec4 uRippleWobble;\nvoid main() {')
      .replace('#include <map_fragment>', RIPPLE_GLSL);
  };
  return material;
}

/** A rippling pulse style from settings (PULSE_PARAMS; any left out: their defaults). */
export function rippleStyle(params = {}) {
  const q = { ...pulseParamDefaults(), ...params };
  return {
    name: 'Custom',
    note: 'made from the sliders',
    ms: q.ms,
    ripple: q,
    scale: () => q.sizeCm,
    opacity: (t) => q.opacity * (t < q.attack ? t / q.attack : ((1 - t) / (1 - q.attack)) ** 1.2),
    spin: q.spin ? (t) => t * q.spin * Math.PI * 2 : null,
    rise: q.riseCm ? (t) => q.riseCm * (1 - (1 - t) ** 2) : null,
  };
}
/** (the old name) */
export const pulseStyleFrom = rippleStyle;

// rippling candidates (PULSE_STYLES: added here, as rippleStyle needs the code above)
Object.assign(PULSE_STYLES, {
  ripple: { ...rippleStyle(), name: 'Ripple', note: 'rings spreading out from the critter, each one wobbling' },
  splash: { ...rippleStyle({ rings: 5, speed: 1.5, train: 0.5, sharpness: 8, wobble: 0.6, lobes: 7, wobbleSpeed: -1.5, twist: 3, core: 0.6, sizeCm: 7, ms: 900 }), name: 'Splash', note: 'many thin, quick rings, wobbling hard' },
  bloom: { ...rippleStyle({ rings: 1.5, speed: 1, train: 1, sharpness: 2, wobble: 0.8, lobes: 6, wobbleSpeed: 0.5, twist: 0, rays: 6, rayDepth: 0.4, core: 0.5, sizeCm: 5.5, ms: 1300, spin: 0.15 }), name: 'Bloom', note: 'one soft petal-edged ring opening out' },
});

/**
 * The ripple shape saved from tools/effects.html (Pulse shape → Save writes the line between the
 * markers: pulses-api.js), or null. When set, it's PULSE_STYLES.saved, and the game uses it.
 */
// <saved-pulse>
export const SAVED_PULSE = null;
// </saved-pulse>
if (SAVED_PULSE) PULSE_STYLES.saved = { ...rippleStyle(SAVED_PULSE), name: 'Saved', note: 'the shape saved from the Pulse shape sliders' };

/** The pulse style the game uses (PULSE_STYLES): the saved shape, if there is one. */
export const PULSE_STYLE = SAVED_PULSE ? 'saved' : 'glow';
const _up = new THREE.Vector3();

export class PainPulses {
  /** `parent`: the world's root (cm units, like the blocks). */
  constructor(parent) {
    this.parent = parent;
    this.textures = {}; // (each style's image, made when first used)
    this.pulses = [];
    // finished pulses' sprites, by style, for the next ones: disposing their materials let
    // three.js free the shader, so the next pulse (each Glowy's, every turn) compiled it again
    this.free = new Map();
  }

  /** A finished pulse's sprite goes back to the pool (see `free`). */
  _release(p) {
    this.parent.remove(p.sprite);
    let list = this.free.get(p.look);
    if (!list) this.free.set(p.look, (list = []));
    list.push(p.sprite);
  }

  /** Starts a pulse of `kind` (PULSE_COLORS) on creature block `block`, at scene time `now` (ms), in `style` (PULSE_STYLES). */
  spawn(world, block, kind, now, style = PULSE_STYLE) {
    // `style`: a PULSE_STYLES name, or a style object (pulseStyleFrom: its image made once, kept on it)
    const look = typeof style === 'object' ? style : PULSE_STYLES[style] ?? PULSE_STYLES[PULSE_STYLE];
    const color = PULSE_COLORS[kind] ?? PULSE_COLORS.hurt;
    let sprite = this.free.get(look)?.pop();
    if (sprite) {
      sprite.material.color.set(color);
      sprite.material.opacity = 0;
    } else {
      const options = {
        color, transparent: true, opacity: 0,
        depthWrite: false, // (normal blending: the glow keeps its own colour over any block)
      };
      const material = look.ripple
        ? rippleMaterial(look, options) // (drawn by the GPU as it plays)
        : new THREE.SpriteMaterial({ ...options, map: (this.textures[style] ??= pulseTexture(look.paint)) });
      sprite = new THREE.Sprite(material);
      sprite.name = 'pain-pulse';
      sprite.renderOrder = 3; // (after the see-through passes)
      sprite.raycast = () => { };
    }
    world.renderedPosition(block, now, sprite.position);
    this.parent.add(sprite);
    this.pulses.push({ sprite, block, t0: now, look });
  }

  /** Grows, fades and moves the pulses to scene time `now` (ms), in front of the critter as seen from `camera`; call once per frame. */
  update(world, now, camera) {
    if (!this.pulses.length) return;
    if (camera) this.parent.worldToLocal(camera.getWorldPosition(_cam));
    this.pulses = this.pulses.filter((p) => {
      const t = (now - p.t0) / (p.look.ms ?? PULSE_MS);
      if (t >= 1 || t < 0) {
        this._release(p);
        return false;
      }
      if (world.get(p.block.x, p.block.y, p.block.z) === p.block) world.renderedPosition(p.block, now, p.at ??= new THREE.Vector3());
      p.at ??= p.sprite.position.clone();
      p.sprite.position.copy(p.at);
      if (camera) p.sprite.position.addScaledVector(_cam.clone().sub(p.at).normalize(), TOWARD_CAMERA_CM);
      const { look } = p;
      if (look.rise) p.sprite.position.addScaledVector(p.at.lengthSq() > 1e-6 ? _up.copy(p.at).normalize() : _up.set(0, 1, 0), look.rise(t)); // (up: away from the world's centre)
      p.sprite.scale.setScalar(look.scale(t));
      p.sprite.material.opacity = look.opacity(t);
      p.sprite.material.rotation = look.spin ? look.spin(t) : 0;
      if (p.sprite.material.userData.ripple) p.sprite.material.userData.ripple.uRippleT.value = t;
      return true;
    });
  }

  clear() {
    for (const p of this.pulses) this._release(p);
    this.pulses = [];
  }
}
