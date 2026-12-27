// The Header Label (threejs-ui README → Header Label): the game's one-line status, top middle windowed
// (`.header-label`, HeaderLabel in App.jsx) and on a plaque low in front of the chest in XR (HeaderPlaque).
// The mode icons, then the cells' shape, the game time, and who's selected, a | divider between them. As the other projects'
// headerLabel.js, drawing this game's own canvas icons (menuIcons.js).
import * as THREE from 'three';
import { GRID_ICONS, VIEW_ICONS, currentView } from './menu.js';
import { drawMenuItemIcon } from './menuIcons.js';
import { ui } from './theme.js';
import { blockProps } from './blocks.js';

/** Each input's icon (threejs-ui's names). */
const INPUT_ICONS = { mk: 'inputMouse', touch: 'inputTouch', pad: 'inputPad', xr: 'inputXR' };

// Whether the last press was a finger's: controlsGuide.js counts a touch screen as the mouse, the label tells them apart
let touch = false;
if (typeof window !== 'undefined') {
  const other = () => (touch = false);
  window.addEventListener('pointerdown', (e) => (touch = e.pointerType === 'touch'), true);
  window.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && (e.movementX || e.movementY) && other(), true);
  window.addEventListener('keydown', other, true);
}
export const lastWasTouch = () => touch;

/**
 * The label's icons for engine state `s`, in threejs-ui's order: the View Mode; what the camera turns round
 * (Observer: the world, Orbit: Object; Critter: you, Orbit: User); the input last touched; Gyro Turning, while a pad's gyro turns it; Head Turning, Head Tracking, while the camera's at it (Orbit
 * and Gyro windowed only: in XR the head is the camera); last the cells' shape, as in File → New.
 */
export function headerIcons(s) {
  return [
    VIEW_ICONS[currentView(s)],
    !s.inXR && (s.controlSchema === 'creature' ? 'orbitUser' : 'orbitObject'),
    INPUT_ICONS[s.inputDevice === 'mk' && s.touchInput ? 'touch' : s.inputDevice],
    !s.inXR && s.gyroTurning && s.gyro.name && 'gyroOn',
    s.turnsHead && 'eyeOn',
    s.tracksHead && 'headOn',
    GRID_ICONS[s.gridMode],
  ].filter(Boolean);
}

/** The label's texts for engine state `s`: the game time, then the selected (or controlled) creature's type, else Observer. */
export const headerTexts = (s) => [formatTime(s.gameTime), s.selectedType ? blockProps(s.selectedType).name : 'Observer'];

/** Game time `sec` as mm:ss, from an hour on HH:mm:ss; the countdown before play: "T -3". */
export function formatTime(sec) {
  if (sec < 0) return `T ${sec}`;
  const p = (n) => String(n).padStart(2, '0');
  const rest = `${p(Math.floor(sec / 60) % 60)}:${p(sec % 60)}`;
  return sec >= 3600 ? `${p(Math.floor(sec / 3600))}:${rest}` : rest;
}

const SIZE = [0.5, 0.04]; // m, at most: the panel's as wide as its line needs
const PX_PER_M = 1600;
const TEXT_PX = 38;
const AHEAD = 0.3; // m before the head…
const DOWN = 0.5; // …m below the eyes…
const FOLLOW = 4; // …swinging round after the way the head faces, this much per second (as every project's)

/** The Header Label in XR. */
export class HeaderPlaque {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(SIZE[0] * PX_PER_M);
    this.canvas.height = Math.round(SIZE[1] * PX_PER_M);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(...SIZE), new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    this.mesh.name = 'xr-header-label';
    this.mesh.renderOrder = 8; // (behind the panels: 9 and up)
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
    this.yaw = null;
    this._last = '';
  }

  /** Hidden; shown again, it starts straight ahead. */
  hide() {
    this.mesh.visible = false;
    this.yaw = null;
  }

  /** Per frame while shown: engine state `s`, the head's position and direction. */
  update(s, { pos, dir }, dt) {
    this.mesh.visible = true;
    this.draw(headerIcons(s), headerTexts(s));
    const yaw = Math.atan2(-dir.x, -dir.z);
    if (this.yaw == null) this.yaw = yaw;
    else this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * Math.min(1, dt * FOLLOW);
    this.mesh.position.set(pos.x - Math.sin(this.yaw) * AHEAD, pos.y - DOWN, pos.z - Math.cos(this.yaw) * AHEAD);
    this.mesh.lookAt(pos);
    this.mesh.scale.setScalar(s.textSize);
  }

  /** One line, the panel only as wide as it needs, centred (the shared drawHeaderLabel's `parts`). */
  draw(icons, texts) {
    const sig = `${ui.id}|${icons.join()}|${texts.join('|')}`;
    if (sig === this._last) return;
    this._last = sig;
    const { canvas } = this, ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    const size = Math.round(TEXT_PX * 1.25), pad = Math.round(TEXT_PX * 0.65), gap = Math.round(size * 0.25);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `600 ${TEXT_PX}px system-ui, sans-serif`;
    const iconsW = icons.length * (size + gap) - gap;
    const dividers = []; // each text's | before it
    let full = iconsW + 2 * pad;
    for (const text of texts) {
      dividers.push(full);
      full += ctx.measureText(text.replace(/\d/g, '0')).width + 2 * pad; // (as wide whatever its digits)
    }
    ctx.save();
    ctx.translate((w - full) / 2, h / 2);
    ctx.beginPath();
    ctx.roundRect(0, -h / 2 + 4, full, h - 8, 24);
    ctx.fillStyle = ui.label;
    ctx.fill();
    ctx.strokeStyle = ui.border;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    for (const x of dividers) {
      ctx.moveTo(x, -h * 0.28);
      ctx.lineTo(x, h * 0.28);
    }
    ctx.stroke();
    icons.forEach((name, i) => drawMenuItemIcon(ctx, name, pad + i * (size + gap) + size / 2, 0, size * 0.86));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ui.text;
    texts.forEach((text, i) => ctx.fillText(text, dividers[i] + pad, ctx.measureText('0').actualBoundingBoxAscent / 2));
    ctx.restore();
    this.texture.needsUpdate = true;
  }
}
