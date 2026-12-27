// The head followed from the tracker's frames (tracker.js), against home: the place and the facing
// Set Home Position keeps (position.js), else those of the first face seen; R3 / the right button makes
// it where the head is now.
//   - Head Tracking (`offset`): how far the head is from home, steadied, in the view's terms (cm: x right,
//     y up, z back, away from the screen); the app moves its camera by that.
//   - Head Turning (`turn`, then `turnStep`): how far the face is turned from home's facing; the app
//     turns its view by that.
// Home's facing stands for the way to the screen, so the camera may sit anywhere and point any way: at
// home you look at the screen, and a lean toward it is a lean in.

import { FARTHEST, NEAREST } from './position.js';

// the tracker's jitter (a few mm, more in depth) let through only past this much, so a still head
// holds the view still; twice as much where the app asks (aiming, where the least shake shows)
const BACKLASH = { x: 0.5, y: 0.5, z: 1.2 }; // cm
const GLIDE_S = 0.035; // the 30 Hz camera's steps glided over at the app's frame rate
const REACH = 60; // cm: the most the head is taken to move across or up
// Tracking Smoothing (0..0.95; 0: only the steadying above and the filters' own): a median of more
// frames (single bad ones thrown out), the filters' cut-offs lowered, at rest and as speed loosens
// them (the jitter itself reads as speed), and a longer glide
const MEDIAN_MORE = 2; // frames either side, at most
const GLIDE_MORE_S = 0.1;
const MIN_CUTOFF = 0.5; // Hz
const BETA = 0.06;
// Head Turning: the face turned this far (degrees) off home's facing is the view's edge
const TURN_ACROSS = 23.4;
const TURN_UP = 13.7;
const STILL = 0.06; // (a share of the half-view)
const MAX_RATE = (120 * Math.PI) / 180; // per second
const FACING_S = 0.15; // the facing a new home takes, steadied over about this
const STALE_MS = 400; // the face unseen this long: no turn

const DEG = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
const median = (list) => [...list].sort((a, b) => a - b)[(list.length - 1) >> 1];

/** `v` (the camera's axes) in home's, for the facing `forward`: x to the player's left, y up, z ahead of them (upright: the head's own tilt to a side left out). */
function homeAxes(forward) {
  const n = Math.hypot(forward[0], forward[2]) || 1;
  const x = [forward[2] / n, 0, -forward[0] / n];
  const y = [forward[1] * x[2], forward[2] * x[0] - forward[0] * x[2], -forward[1] * x[0]];
  return (v) => [dot(v, x), dot(v, y), dot(v, forward)];
}

/** `place` from `home` ({ place, axes }), in the view's terms (cm): { x (right), y (up), z (back) }. */
function offsetFrom(place, home) {
  const [x, y, z] = home.axes(place.map((v, k) => v - home.place[k]));
  return { x: -x, y, z: -z };
}

/** An offset in words: "3 cm left, 2 cm in", or "at home". */
export function offsetText(o) {
  const part = (v, pos, neg) => (Math.abs(v) < 1 ? null : `${Math.round(Math.abs(v))} cm ${v > 0 ? pos : neg}`);
  return [part(o.x, 'right', 'left'), part(o.y, 'up', 'down'), part(o.z, 'back', 'in')].filter(Boolean).join(', ') || 'at home';
}

/**
 * Head Turning's step for a frame of `dt` seconds: { yaw, pitch } (radians) to add to the view's (yaw
 * grows to the left, pitch up, as three.js's). `turned`: HeadTracker's turn(), or null; `camera`: its
 * `fov` (degrees, up and down) and `aspect`. As a gyro would, the view turns the way the face does, at
 * a rate in step with how far off home that is; past a small still patch, so it can be held.
 * `multiplier`: Turn Multiplier; `settle`: the seconds to close most (63%) of the gap.
 */
export function turnStep(turned, camera, dt, multiplier = 1, settle = 0.7) {
  const mag = turned ? Math.hypot(turned.x, turned.y) : 0;
  if (mag <= STILL) return { yaw: 0, pitch: 0 };
  const k = (mag - STILL) / mag; // (the still patch taken off, smoothly)
  const tanY = Math.tan((camera.fov * DEG) / 2);
  const most = MAX_RATE * multiplier;
  const step = (off) => Math.min(most, Math.max(-most, (off * multiplier) / settle)) * dt;
  return { yaw: -step(Math.atan(turned.x * k * tanY * camera.aspect)), pitch: step(Math.atan(turned.y * k * tanY)) };
}

/**
 * The 1€ filter (Casiez et al.) over a few values together, after a median: steady when still, quick
 * when moving. `cutoff` (Hz, at rest), `beta` (how much speed loosens it) and `frames` (the median's)
 * may change as it runs; `each`: the values' speeds taken apart, not as one.
 */
class Steady {
  constructor(each = false) {
    this.each = each;
    this.reset();
  }

  reset() {
    this.x = null;
    this.recent = [];
  }

  filter(raw, t, { cutoff, beta, frames }) {
    this.recent.push(raw);
    while (this.recent.length > frames) this.recent.shift();
    const m = raw.map((_, i) => median(this.recent.map((p) => p[i])));
    if (!this.x) {
      this.x = m;
      this.dx = m.map(() => 0);
    } else {
      const dt = Math.max(1e-3, t - this.t);
      this.dx = this.dx.map((d, i) => d + alpha(1, dt) * ((m[i] - this.x[i]) / dt - d));
      const speed = Math.hypot(...this.dx);
      this.x = this.x.map((v, i) => v + alpha(cutoff + beta * (this.each ? Math.abs(this.dx[i]) : speed), dt) * (m[i] - v));
    }
    this.t = t;
    return this.x;
  }
}

export class HeadTracker {
  constructor() {
    this.saved = null;
    this.places = new Steady(true);
    this.turns = new Steady();
    this.setSmoothing(0, 0);
    this.reset();
  }

  /** The home set ({ place, forward }: position.js), or null for the first face seen. */
  setHome(home) {
    this.saved = home;
    this.reset();
  }

  /** Tracking Smoothing and Path Smoothing, 0..0.95. */
  setSmoothing(tracking, turning) {
    this.smoothing = tracking;
    this.placeSteadying = { cutoff: MIN_CUTOFF * (1 - 0.6 * tracking), beta: BETA * (1 - tracking), frames: 1 + 2 * Math.round(tracking * MEDIAN_MORE) };
    // (the turn's in shares of the half-view; at most 9 frames, 0.15 s late)
    this.turnSteadying = { cutoff: 3 * (1 - turning) ** 2 + 0.05, beta: 0.3 * (1 - turning), frames: 1 + 2 * Math.round(turning * 4) };
  }

  /** Forgets the head (nothing using it): the home set is home again. */
  reset() {
    this.home = null;
    this.wantHome = false;
    this.place = null; // the head's place, steadied (the camera's space); a face lost, its last
    this.facing = null; // the way the face points, steadied
    this.turned = null; // Head Turning's { x, y }, steadied
    this.seenAt = -Infinity;
    this.lastTime = null;
    this.places.reset();
    this.centre();
  }

  centre() {
    this.turns.reset();
    this.shown = { x: 0, y: 0, z: 0 };
    this.held = { x: 0, y: 0, z: 0 }; // (the target past the backlash)
  }

  /** R3 / the right button: where the head is next becomes home. */
  recenter() {
    this.wantHome = true;
  }

  /** Takes in the tracker's frame `latest` (or null), once each. */
  read(latest) {
    if (!latest?.face || latest.time === this.lastTime || !latest.place.every(Number.isFinite) || latest.place[2] > -5) return;
    const t = latest.time / 1000;
    const forward = latest.rotation.slice(6); // (the head's z axis: the way it faces)
    this.place = this.places.filter(latest.place, t, this.placeSteadying);
    const k = this.facing ? 1 - Math.exp(-(latest.time - this.lastTime) / 1000 / FACING_S) : 1;
    const f = k === 1 ? forward : this.facing.map((v, i) => v + (forward[i] - v) * k);
    this.facing = f.map((v) => v / Math.hypot(...f));
    this.lastTime = this.seenAt = latest.time;
    if (!this.home || this.wantHome) {
      const from = !this.wantHome && this.saved?.place ? this.saved : { place: this.place, forward: this.facing };
      this.home = { place: [...from.place], axes: homeAxes(from.forward ?? [0, 0, 1]) };
      this.wantHome = false;
      this.centre();
    }
    const [x, y, z] = this.home.axes(forward);
    if (z > 0.1) {
      const [sx, sy] = this.turns.filter([-x / z / Math.tan(TURN_ACROSS * DEG), y / z / Math.tan(TURN_UP * DEG)], t, this.turnSteadying);
      this.turned = { x: Math.min(1, Math.max(-1, sx)), y: Math.min(1, Math.max(-1, sy)) };
    }
  }

  /** Head Turning: how far the face is turned from home's facing, { x (right), y (up) }, ±1 at the view's edges; or null with no face at `now` (performance.now()). */
  turn(now) {
    return now - this.seenAt < STALE_MS ? this.turned : null;
  }

  /** The head from home, unsteadied by the backlash, for words: { x, y, z } (cm), or null. */
  away() {
    return this.home && this.place ? offsetFrom(this.place, this.home) : null;
  }

  /** Head Tracking: the head's offset from home, { x, y, z } (cm), or null before a home. `dt`, the frame's seconds; `steadier`: more jitter held back. */
  offset(dt, steadier = false) {
    const o = this.away();
    if (!o) return null;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    // (in and back: over the tracker's whole range, and never up to the screen itself)
    const d = -this.home.place[2];
    const near = Math.max(-0.7 * d, Math.min(0, NEAREST - d));
    const target = { x: clamp(o.x, -REACH, REACH), y: clamp(o.y, -REACH, REACH), z: clamp(o.z, near, Math.max(0, FARTHEST - d)) };
    const a = 1 - Math.exp(-dt / (GLIDE_S + GLIDE_MORE_S * this.smoothing));
    const { held, shown } = this;
    for (const k of ['x', 'y', 'z']) {
      const b = BACKLASH[k] * (steadier ? 2 : 1);
      if (target[k] - held[k] > b) held[k] = target[k] - b;
      else if (held[k] - target[k] > b) held[k] = target[k] + b;
      shown[k] += (held[k] - shown[k]) * a;
    }
    return { ...shown };
  }
}
