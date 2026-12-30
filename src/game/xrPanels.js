import { drawWell, layoutWell } from './wellCanvas.js';
import { GRAPH_SERIES, drawPopGraph } from './popGraph.js';
import * as THREE from 'three';
import { TOOLS } from './tools.js';
import { drawToolIcon, roundRect } from './icons.js';
import { drawMenuItemIcon } from './menuIcons.js';
import { CONTROL_SCHEMAS, guideControls } from './controls.js';
import { controlsGuide, guideImage } from './controlsGuide.js';
import { GRID_ICONS, splitLabel } from './menu.js';
import { gridMode } from './lattice.js';
/** The rows of the Controls table of control schema `table` (id). */
/** The Controls guide of control schema `table` (id) for input `input` (threejs-ui's controlsGuide.js). */
const guideOf = (table, input) => controlsGuide(input ?? 'xr', guideControls(CONTROL_SCHEMAS[table] ?? CONTROL_SCHEMAS.observer));
/** That guide's height drawn `w` px wide, and the gap after it. */
const guideHeight = (section, w) => {
  const g = guideOf(section.table, section.input);
  return Math.round(((w - 2 * WELL_PAD) * g.height) / g.width) + 2 * WELL_PAD + BUTTON_GAP; // (in a well, padded)
};
import { drawCell, cellWidth } from './inputIcons.js';
import { subscribeTheme, ui } from './theme.js';
import { drawSwitch, isToggle } from './toggle.js';

/** Every XR panel's thickness: a slab this deep (m, in the world) behind its face (its corners rounded like the face's frame). */
const PANEL_DEPTH_M = 0.01;
const SLAB_MATERIAL = new THREE.MeshStandardMaterial({ color: ui.slab, roughness: 0.55, metalness: 0.15, transparent: true, opacity: 0.8, depthWrite: false }); // (slightly see-through)
subscribeTheme(() => SLAB_MATERIAL.color.set(ui.slab));

/** A flat plane textured with a 2D canvas, used for in-world UI panels in XR (with a slab behind it: updateSlab). */
class CanvasPanel {
  constructor(pxW, pxH, widthM) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = pxW;
    this.canvas.height = pxH;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const heightM = (widthM * pxH) / pxW;
    // (alphaTest: the clear rest of the canvas doesn't write depth, or it would hide or z-fight a
    // panel beside it; front only: from behind, its slab's back shows: updateSlab)
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, alphaTest: 0.01, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), this.material);
    this.mesh.renderOrder = 10;
    this.pxPerM = pxW / widthM; // pixel density (at scale 1): resizing keeps it, so the contents keep their size
    this.dockScale = 1; // its scale docked on a controller (each panel's density × this comes out about the same)
    this.box = null; // the visible panel (canvas px: { x, y, w, h }), set by draw; the rest of the canvas is clear
    this.button = null; // its toggle button (canvas px)
    this.isOpen = false; // open (not just its button): only then is it resizable
    this.limits = null; // the visible panel's size limits (m at scale 1: { minWidth, maxWidth, minHeight, maxHeight })
    this.boxMarginPx = 0; // canvas px around the visible panel (both sides together)
    this.corner = null; // where its resize handle is: 'br' (free: the top left stays put), 'tr' (docked: it stands on its bottom edge) or null (none)
    this.handleHot = false; // its resize handle is pointed at or dragged
  }

  /** Canvas px per mm as seen docked: frames and buttons are drawn to the same mm on every panel. */
  get pxPerMm() {
    return this.pxPerM / this.dockScale / 1000;
  }

  /** The plane's size (m, at scale 1). */
  get width() {
    return this.mesh.geometry.parameters.width;
  }

  get height() {
    return this.mesh.geometry.parameters.height;
  }

  /**
   * Makes the visible panel `widthM` × `heightM` (m at scale 1, within `limits`): a bigger or
   * smaller canvas at the same pixel density, so the contents don't scale.
   */
  resizeBox(widthM, heightM) {
    const L = this.limits;
    if (!L) return;
    const w = THREE.MathUtils.clamp(widthM, L.minWidth, L.maxWidth), h = THREE.MathUtils.clamp(heightM, L.minHeight, L.maxHeight);
    this._setCanvasSize(Math.round(w * this.pxPerM) + this.boxMarginPx, Math.round(h * this.pxPerM) + this.boxMarginPx);
  }

  /** What to remember of its size ({ width, height }: canvas px), and putting it back (see resizeBox). */
  get size() {
    return { width: this.canvas.width, height: this.canvas.height };
  }

  set size({ width, height }) {
    if (Number.isFinite(width) && Number.isFinite(height)) this.resizeBox((width - this.boxMarginPx) / this.pxPerM, (height - this.boxMarginPx) / this.pxPerM);
  }

  /** The canvas `pxW` × `pxH`, the plane to match, keeping its top-left corner where it is. */
  _setCanvasSize(pxW, pxH) {
    if (pxW === this.canvas.width && pxH === this.canvas.height) return;
    const w = pxW / this.pxPerM, h = pxH / this.pxPerM;
    // the plane is centred on the mesh's position
    const shift = new THREE.Vector3((w - this.width) / 2, -(h - this.height) / 2, 0).multiplyScalar(this.mesh.scale.x).applyQuaternion(this.mesh.quaternion);
    this.mesh.position.add(shift);
    this.canvas.width = pxW;
    this.canvas.height = pxH;
    // a texture can't change size once uploaded: a new one for the new canvas
    this.texture.dispose();
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material.map = this.texture;
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.PlaneGeometry(w, h);
    this._last = ''; // redraw
  }

  /** The resize handle's square (canvas px across: the same size in metres on every panel). */
  get _gripPx() {
    return Math.round(RESIZE_GRIP_M * this.pxPerM);
  }

  /** Whether `uv` (a ray hit) is on the resize handle (open, with a `corner`). */
  onResizeHandle(uv) {
    const b = this.box, g = this._gripPx;
    if (!this.isOpen || !this.corner || !this.limits || !b) return false;
    const { px, py } = this._px(uv);
    if (px < b.x + b.w - g || px > b.x + b.w) return false;
    return this.corner === 'tr' ? py >= b.y && py <= b.y + g : py >= b.y + b.h - g && py <= b.y + b.h;
  }

  /** The resize handle: diagonal ridges in its corner of the visible panel. */
  _drawResizeHandle(ctx) {
    const b = this.box;
    if (!this.isOpen || !this.corner || !this.limits || !b) return;
    const k = this._gripPx / 64, inset = 14 * k;
    const right = b.x + b.w - inset, cy = this.corner === 'tr' ? b.y + inset : b.y + b.h - inset, dir = this.corner === 'tr' ? 1 : -1;
    ctx.save();
    ctx.strokeStyle = this.handleHot ? ui.link : ui.ink(0.4);
    ctx.lineWidth = (this.handleHot ? 5 : 3) * k;
    ctx.lineCap = 'round';
    for (const d of [18, 32, 46]) {
      ctx.beginPath();
      ctx.moveTo(right - d * k, cy);
      ctx.lineTo(right, cy + dir * d * k);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** `uv` (a ray hit) in canvas px. */
  _px(uv) {
    return { px: uv.x * this.canvas.width, py: (1 - uv.y) * this.canvas.height };
  }

  /** Whether `uv` (a ray hit) is on the visible panel. */
  inBox(uv) {
    const b = this.box;
    if (!b) return false;
    const { px, py } = this._px(uv);
    return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
  }

  /** Whether `uv` is on the toggle button. */
  onToggle(uv) {
    const b = this.button;
    if (!b) return false;
    const { px, py } = this._px(uv);
    return px >= b.x - 8 && px <= b.x + b.w + 8 && py >= b.y - 8 && py <= b.y + b.h + 8;
  }

  /**
   * Call per frame (while shown): the panel's 3D body, a slab PANEL_DEPTH_M deep in the world
   * (whatever the panel's scale) behind the visible panel, its outline the frame's (a rounded
   * rectangle: rounded at the 4 corners, straight front and back edges). Rebuilt only when its
   * size changes.
   */
  updateSlab() {
    const b = this.boxMetres(), s = this.mesh.scale.x || 1;
    const w = b.right - b.left, h = b.top - b.bottom, d = PANEL_DEPTH_M / s;
    if (w <= 0 || h <= 0) return;
    const r = Math.min((FRAME_RADIUS_MM + FRAME_LINE_MM / 2) / 1000 / this.dockScale, w / 2, h / 2); // (the frame's outer corner, in the panel's metres)
    if (!this.slab) {
      this.slab = new THREE.Mesh(new THREE.BufferGeometry(), SLAB_MATERIAL);
      this.slab.raycast = () => {}; // (the face is what's pointed at)
      this.slab.name = 'xr-panel-slab';
      this.mesh.add(this.slab);
      this.slab.renderOrder = this.mesh.renderOrder - 1; // (behind its face: drawn first)
    }
    const key = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}`;
    if (key !== this._slabKey) {
      this._slabKey = key;
      this.slab.geometry.dispose();
      const shape = new THREE.Shape(), x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
      shape.moveTo(x0 + r, y0);
      shape.lineTo(x1 - r, y0);
      shape.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
      shape.lineTo(x1, y1 - r);
      shape.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
      shape.lineTo(x0 + r, y1);
      shape.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
      shape.lineTo(x0, y0 + r);
      shape.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
      this.slab.geometry.dispose();
      this.slab.geometry = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 6 });
    }
    this.slab.position.set((b.left + b.right) / 2, (b.top + b.bottom) / 2, -d - 0.0003 / s); // (it runs from -d to just behind the face: no z-fighting)
  }

  /**
   * The visible panel on the plane, in metres from its centre (at scale 1): { left, right, top,
   * bottom }, and `button`: the toggle button's centre (x).
   */
  boxMetres() {
    const { width, height } = this.mesh.geometry.parameters, c = this.canvas;
    const sx = width / c.width, sy = height / c.height;
    const b = this.box ?? { x: 0, y: 0, w: c.width, h: c.height };
    const button = this.button ? this.button.x + this.button.w / 2 : b.x + b.w / 2;
    return { left: -width / 2 + b.x * sx, right: -width / 2 + (b.x + b.w) * sx, top: height / 2 - b.y * sy, bottom: height / 2 - (b.y + b.h) * sy, button: -width / 2 + button * sx };
  }
}

const RESIZE_GRIP_M = 0.022; // a panel's resize handle: a square this wide in its corner
const PX_TO_M = 0.17 / 1000; // the Edit panel's pixel density (the others match it docked: see Engine's XR_PANELS)

const SLOT = 104, SLOT_GAP = 14;

// every panel's frame and toggle button, in mm as seen docked (see CanvasPanel.pxPerMm)
const FRAME_RADIUS_MM = 5.6, FRAME_LINE_MM = 0.6, BUTTON_RADIUS_MM = 2.3, BUTTON_LINE_MM = 0.8, TITLE_MM = 6.8;
/** A panel's title font (beside its toggle button): the same size on every panel. */
const TITLE_FONT = (panel) => `700 ${Math.round(TITLE_MM * panel.pxPerMm)}px system-ui, -apple-system, Segoe UI, sans-serif`;

/**
 * `panel`'s frame round its visible panel `box` (canvas px): the same dark fill, rim and
 * rounding on every panel; `highlight`: a bright rim (held or pointed at).
 */
function panelFrame(ctx, panel, box, highlight = false) {
  const k = panel.pxPerMm, line = FRAME_LINE_MM * k * (highlight ? 2 : 1);
  roundRect(ctx, box.x + line / 2, box.y + line / 2, box.w - line, box.h - line, FRAME_RADIUS_MM * k);
  ctx.fillStyle = ui.panelXR;
  ctx.fill();
  ctx.strokeStyle = highlight ? ui.link : ui.ink(0.22);
  ctx.lineWidth = line;
  ctx.stroke();
}

/**
 * `panel`'s toggle button (top left, like the windowed panels' header buttons): `icon` on it,
 * highlighted while pointed at.
 */
function toggleButton(ctx, panel, icon, hot) {
  const b = panel.button, k = panel.pxPerMm;
  roundRect(ctx, b.x, b.y, b.w, b.h, BUTTON_RADIUS_MM * k);
  ctx.fillStyle = hot ? ui.accent(0.42) : ui.ink(0.10); // (physics-sandbox's: the focus blue lit, else grey, always outlined)
  ctx.fill();
  ctx.strokeStyle = hot ? ui.accent() : ui.ink(0.16);
  ctx.lineWidth = (hot ? BUTTON_LINE_MM : BUTTON_LINE_MM / 2) * k;
  ctx.stroke();
  drawMenuItemIcon(ctx, icon, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.66);
}

// the Edit panel's layout (px): its header (the pencil button, the title), the actions (Eat, Excrete:
// up to two rows), the Block dropdown, then (open) the tools' well beneath it, indented
// (sizes match Options': its rows are as tall as Options' buttons, its title and text as big, as seen docked)
const RH_PAD = 24, RH_BTN = 60, RH_HEAD = RH_PAD + RH_BTN + 29, RH_ROW = 67, RH_GAP = 11, RH_INDENT = 40, RH_WELL_PAD = 18;
const RH_ROW_RADIUS = 21, RH_ROW_PAD = 21, RH_ICON = 44, RH_TITLE_GAP = 23;
const RH_SLOTS_X = RH_PAD + RH_INDENT + RH_WELL_PAD; // the first tool slot's left
const rhWidth = (perRow) => RH_SLOTS_X + perRow * SLOT + (perRow - 1) * SLOT_GAP + RH_WELL_PAD + RH_PAD;
const rhHeight = (rows) => RH_HEAD + 4 * (RH_ROW + RH_GAP) + 2 * RH_WELL_PAD + rows * SLOT + (rows - 1) * SLOT_GAP + RH_PAD; // (three action rows, the dropdown, the well)
const RH_MIN_PER_ROW = 3, RH_START_PER_ROW = 5; // tools to a row: at least, and at first (roughly square, like the windowed panel)
const RH_FONT = '500 32px system-ui, -apple-system, Segoe UI, sans-serif';

/**
 * The Edit panel (docked on the right controller at first), like the windowed one: a pencil button that
 * shows or hides the rest (hidden: only the button), the selected creature's actions when it has any (Eat: the button for it
 * and the blocks it could eat; Excrete: the button and the block that would come out; the
 * trigger on one does it), and, under Observer controls, a Block dropdown showing the current
 * block or tool (a message instead, for a moment) that opens the tool selector beneath it, in a dark well.
 * The plane keeps its full size; what isn't drawn is clear. Resizing changes its width (how many
 * tools to a row); its height follows.
 */
export class RightHudPanel extends CanvasPanel {
  constructor() {
    const perRow = RH_START_PER_ROW;
    super(rhWidth(perRow), rhHeight(Math.ceil(TOOLS.length / perRow)), rhWidth(perRow) * PX_TO_M);
    this.mesh.name = 'xr-hud-right';
    this.button = { x: RH_PAD, y: RH_PAD, w: RH_BTN, h: RH_BTN };
    this.perRow = perRow;
    this.limits = { minWidth: rhWidth(RH_MIN_PER_ROW) * PX_TO_M, maxWidth: rhWidth(TOOLS.length) * PX_TO_M, minHeight: 0, maxHeight: Infinity };
    this.rows = []; // the pressable rows drawn last ({ id: 'eat' | 'excrete' | 'tools', x, y, w, h })
    this.slotsY = null; // the tool slots' top, when they're drawn
    this._last = '';
  }

  /** Resized: the width sets how many tools fit in a row (`heightM` doesn't matter: the height follows). */
  resizeBox(widthM) {
    const w = THREE.MathUtils.clamp(widthM, this.limits.minWidth, this.limits.maxWidth) / PX_TO_M;
    this.perRow = THREE.MathUtils.clamp(Math.floor((w - rhWidth(1)) / (SLOT + SLOT_GAP)) + 1, RH_MIN_PER_ROW, TOOLS.length);
    this._setCanvasSize(rhWidth(this.perRow), rhHeight(Math.ceil(TOOLS.length / this.perRow)));
  }

  /**
   * d = { open, actions ({ eat: [block types], excrete: block type | null }), glyphs (the
   * input glyphs for them: { eat, excrete }, inputIcons.js tokens), tools (the dropdown shows:
   * Observer controls), toolsOpen (its selector shows), toolIndex, label (the tool's name),
   * message (instead of it, for a moment), style (the icons' look: { materials, smooth }, see
   * drawToolIcon), hover ('toggle', 'eat', 'excrete', 'tools', a tool slot's index, or null) }.
   */
  draw(d) {
    const { open, actions = { eat: [], excrete: null, mate: [] }, glyphs, tools, toolsOpen, toolIndex, label, message, style = {}, hover = null } = d;
    const sig = `${ui.id}|${open}|${actions.eat.join(',')}|${actions.excrete}|${(actions.mate ?? []).join(',')}|${tools}|${toolsOpen}|${toolIndex}|${label}|${message || ''}|${style.materials}|${!!style.smooth}|${hover}|${gridMode()}|${this.perRow}|${this.corner}|${this.handleHot}`; // (icons show the grid's block shape)
    if (sig === this._last) return;
    this._last = sig;
    this.isOpen = open;
    const wellRows = Math.ceil(TOOLS.length / this.perRow), wellH = 2 * RH_WELL_PAD + wellRows * SLOT + (wellRows - 1) * SLOT_GAP;
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    this.rows = [];
    this.slotsY = null;
    // laid out top to bottom: the Block dropdown and its well (when open), then what the
    // selected creature can do now (Consume, Excrete) at the bottom
    let y = RH_HEAD;
    const rowAt = (id) => {
      const r = { id, x: RH_PAD, y, w: W - 2 * RH_PAD, h: RH_ROW };
      y += RH_ROW + RH_GAP;
      this.rows.push(r);
      return r;
    };
    const toolsRow = open && tools ? rowAt('tools') : null;
    const wellY = y;
    if (open && tools && toolsOpen) y += wellH + RH_GAP;
    const eatRow = open && actions.eat.length ? rowAt('eat') : null;
    const excreteRow = open && actions.excrete ? rowAt('excrete') : null;
    const mateRow = open && actions.mate?.length ? rowAt('mate') : null;
    // the panel: just the button when hidden, else down to its last row (or the well)
    const panelW = open ? W : RH_BTN + 2 * RH_PAD;
    const panelH = !open ? RH_BTN + 2 * RH_PAD : this.rows.length ? y - RH_GAP + RH_PAD : RH_BTN + 2 * RH_PAD;
    this.box = { x: 0, y: 0, w: panelW, h: Math.min(H, panelH) };
    panelFrame(ctx, this, this.box);
    // the pencil button
    const b = this.button;
    // a row: like Options' buttons
    const pressable = (x, y, w, h, hot) => {
      roundRect(ctx, x, y, w, h, RH_ROW_RADIUS);
      ctx.fillStyle = hot ? ui.accent(0.42) : ui.ink(0.10);
      ctx.fill();
      ctx.strokeStyle = hot ? ui.accent() : ui.ink(0.16);
      ctx.lineWidth = hot ? 4 : 2;
      ctx.stroke();
    };
    toggleButton(ctx, this, 'edit', hover === 'toggle');
    if (!open) return void (this.texture.needsUpdate = true);
    this._drawResizeHandle(ctx);
    ctx.fillStyle = ui.text;
    ctx.font = TITLE_FONT(this);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, 'Edit', W - (b.x + b.w + RH_TITLE_GAP) - RH_PAD), b.x + b.w + RH_TITLE_GAP, b.y + b.h / 2);
    // an action: its button's glyph, its name, the blocks it concerns at the right
    const actionRow = (r, name, tokens, types) => {
      const cy = r.y + r.h / 2;
      pressable(r.x, r.y, r.w, r.h, hover === r.id);
      const gh = RH_ICON;
      drawCell(ctx, tokens, r.x + RH_ROW_PAD, cy, gh);
      const gx = r.x + RH_ROW_PAD + cellWidth(ctx, tokens, gh) + 17;
      ctx.font = RH_FONT;
      ctx.fillStyle = ui.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, gx, cy);
      const icon = RH_ICON;
      types.forEach((type, i) => {
        const tool = TOOLS.find((t) => t.block === type) ?? { id: type, block: type };
        drawToolIcon(ctx, tool, r.x + r.w - RH_ROW_PAD - icon / 2 - i * (icon + 8), cy, icon, style);
      });
    };
    if (eatRow) actionRow(eatRow, 'Consume', glyphs.eat, actions.eat);
    if (excreteRow) actionRow(excreteRow, 'Excrete', glyphs.excrete, [actions.excrete]);
    if (mateRow) actionRow(mateRow, 'Mate', glyphs.mate, actions.mate);
    if (toolsRow) {
      // the Block dropdown: this world's cell shape, "Block", at the right the current block or tool
      // (its icon left of its name; a message instead, for a moment), the chevron
      const r = toolsRow, cy = r.y + r.h / 2;
      pressable(r.x, r.y, r.w, r.h, hover === 'tools');
      const gh = RH_ICON;
      drawMenuItemIcon(ctx, GRID_ICONS[gridMode()], r.x + RH_ROW_PAD + gh / 2, cy, gh);
      const tx = r.x + RH_ROW_PAD + gh + 17;
      ctx.font = RH_FONT;
      ctx.fillStyle = ui.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('Block:', tx, cy);
      const chevron = RH_ICON, valueRight = r.x + r.w - RH_ROW_PAD - chevron - 17, icon = RH_ICON;
      const room = valueRight - (tx + ctx.measureText('Block: ').width);
      ctx.textAlign = 'right';
      ctx.fillStyle = message ? ui.caution : ui.text;
      const text = fit(ctx, message || label, message ? room : room - icon - 10);
      ctx.fillText(text, valueRight, cy);
      if (!message) drawToolIcon(ctx, TOOLS[toolIndex], valueRight - ctx.measureText(text).width - 10 - icon / 2, cy, icon, style);
      drawMenuItemIcon(ctx, toolsOpen ? 'dropdownOpen' : 'dropdown', r.x + r.w - RH_ROW_PAD - chevron / 2, cy, chevron);
    }
    if (toolsRow && toolsOpen) {
      // the selector's well (like Debug's readouts), indented under the dropdown
      const wx = RH_PAD + RH_INDENT, wy = wellY, ww = W - RH_PAD - wx, wh = wellH;
      this.slotsY = wy + RH_WELL_PAD;
      roundRect(ctx, wx, wy, ww, wh, 16);
      ctx.fillStyle = ui.well;
      ctx.fill();
      ctx.strokeStyle = ui.ink(0.16);
      ctx.lineWidth = 2;
      ctx.stroke();
      TOOLS.forEach((t, i) => {
        const x = RH_SLOTS_X + (i % this.perRow) * (SLOT + SLOT_GAP), y = this.slotsY + Math.floor(i / this.perRow) * (SLOT + SLOT_GAP);
        roundRect(ctx, x, y, SLOT, SLOT, 16);
        ctx.fillStyle = i === hover ? ui.accent(0.42) : i === toolIndex ? ui.ink(0.20) : ui.ink(0.07);
        ctx.fill();
        drawToolIcon(ctx, t, x + SLOT / 2, y + SLOT / 2, SLOT * 0.78, style);
        if (i === toolIndex || i === hover) {
          roundRect(ctx, x - 3, y - 3, SLOT + 6, SLOT + 6, 18);
          ctx.strokeStyle = i === hover ? ui.accent() : ui.strong;
          ctx.lineWidth = 7;
          ctx.stroke();
        }
      });
    }
    this.texture.needsUpdate = true;
  }

  /** uv from a raycast hit -> 'toggle' (the pencil button), 'eat' / 'excrete' (an action), 'tools' (the dropdown), the index of the tool slot under it, or null. */
  hitTest(uv) {
    const px = uv.x * this.canvas.width, py = (1 - uv.y) * this.canvas.height;
    const inside = (q, m = 0) => px >= q.x - m && px <= q.x + q.w + m && py >= q.y - m && py <= q.y + q.h + m;
    if (this.onToggle(uv)) return 'toggle';
    const row = this.rows.find((r) => inside(r));
    if (row) return row.id;
    if (this.slotsY == null || py < this.slotsY - SLOT_GAP / 2) return null;
    const col = Math.floor((px - RH_SLOTS_X + SLOT_GAP / 2) / (SLOT + SLOT_GAP)), line = Math.floor((py - this.slotsY + SLOT_GAP / 2) / (SLOT + SLOT_GAP));
    const i = line * this.perRow + col;
    return col >= 0 && col < this.perRow && i >= 0 && i < TOOLS.length ? i : null;
  }
}

const MENU_WIDTH_M = 0.31; // wide enough for the longer Options labels
// an open dropdown's choices: two to a row beneath its button, indented (from xr-music-threejs)
const OPTION_H = 52, OPTION_GAP = 12, OPTION_INDENT = 54, OPTION_ICON = 32, CHECK = 30;
const OPTION_FONT = '400 28px system-ui, -apple-system, Segoe UI, sans-serif';

/** Two choices to a row, or one when a label wouldn't fit in half the width `w`. */
function optionColumns(ctx, options, w) {
  ctx.font = OPTION_FONT;
  const room = (w - OPTION_GAP) / 2 - 36 - CHECK - 10;
  return options.every((o) => ctx.measureText(o.label).width + (o.icon ? OPTION_ICON + 14 : 0) <= room) ? 2 : 1;
}

/** What a menu button's right edge shows: an arrow to a submenu, or a dropdown's (or section's) chevron. */
function trailingIcon(it) {
  if (it.more) return 'more'; // (it opens a panel of its own)
  if (it.submenu) return 'forward';
  const open = (it.dropdown ?? it.section)?.open;
  if (open !== undefined) return open ? 'dropdownOpen' : 'dropdown';
  return null;
}

// the menu's buttons: height and gap
const BUTTON_H = 70, BUTTON_GAP = 12;
const SLIDER_TRACK = 280; // a slider's track: as long in every slider (the windowed 120 px at the canvas's scale, as every project's)
// a section's readouts (Debug: `rows`, `log`): a dark framed box (like the windowed .debug-box), its
// padding, a key / value row's height, a log line's; the log shows at least LOG_MIN_LINES, and
// grows into the room the panel has
const WELL_PAD = 18, KV_ROW = 42, LOG_LINE = 36, LOG_MIN_LINES = 6;
const KV_FONT = '600 28px system-ui, -apple-system, Segoe UI, sans-serif', MONO_FONT = '400 27px ui-monospace, Consolas, monospace';
const LOG_COLORS = { get log() { return ui.text; }, get info() { return ui.link; }, get warn() { return ui.caution; }, get error() { return ui.warn; } };
/** A section's readouts' height: its key / value box, its log box (`logLines` lines). */
const wellHeight = (section, logLines) =>
  (section.rows ? 2 * WELL_PAD + section.rows.length * KV_ROW + BUTTON_GAP : 0) +
  (section.graph ? GRAPH_BOX_H + BUTTON_GAP : 0) +
  (section.log ? 2 * WELL_PAD + logLines * LOG_LINE + BUTTON_GAP : 0);
// Debug → Graphs (popGraph.js): the graph's height, and its legend beneath (GRAPH_LEGEND_COLS a row: each series' line, name and count now)
const GRAPH_H = 380, GRAPH_LEGEND_COLS = 3, GRAPH_LEGEND_ROW = 38;
const GRAPH_BOX_H = 2 * WELL_PAD + GRAPH_H + 10 + Math.ceil(GRAPH_SERIES.length / GRAPH_LEGEND_COLS) * GRAPH_LEGEND_ROW;

/** A section's dark framed box (x, y, w, h). */
function well(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = ui.well;
  ctx.fill();
  ctx.strokeStyle = ui.wellBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
}

const METER_EASE = 6; // per second: how quickly a well's bar closes on its value
const MENU_PAD = 26, MENU_BTN = 64; // the gear button: inset from the panel's corner, and its size
const MENU_LIMITS = { minWidth: 0.22, maxWidth: 0.6, minHeight: 0.15, maxHeight: 0.85 }; // the visible panel (m, at scale 1)

/**
 * Options for XR, like the windowed Options panel: the gear button (top left) that opens it
 * (pausing) or closes it, the menu's title beside it, then the menu. Closed, only the button
 * shows. Docked on the left controller at first (see Engine's XR panels). Resizing sets its
 * width and how tall it may get; a menu taller than that scrolls (scrollBy).
 * The template for the other menus drawn from a model (Performance, Debug: SidePanel): `icon`, its
 * button's; `pxW`, `pxH`: its canvas at first.
 */
export class MenuPanel extends CanvasPanel {
  constructor(icon = 'gear', name = 'xr-menu', pxW = 954, pxH = 1760) {
    super(pxW, pxH, (MENU_WIDTH_M * pxW) / 954); // same pixel density as before (800 px per 0.26 m); tall enough for Options with Controls open
    this.mesh.name = name;
    this.icon = icon;
    this.material.depthTest = false;
    this.mesh.renderOrder = 20;
    this.button = { x: 6 + MENU_PAD, y: 6 + MENU_PAD, w: MENU_BTN, h: MENU_BTN };
    this.limits = MENU_LIMITS;
    this.boxMarginPx = 12;
    this.dockScale = 0.5;
    this.scroll = 0; // px the menu is scrolled down
    this.view = null; // where the menu shows (canvas px: { y0, y1 }); out of it is hidden
    this.rects = [];
    this.meters = new Map(); // a well's bars (Performance's) as drawn, by row name: eased toward their values (_easeMeters)
    this._last = '';
  }

  /** Each frame: the wells' bars ease toward their values, redrawn while they move. */
  _easeMeters(model) {
    const now = performance.now(), dt = Math.min(0.1, (now - (this._metersAt ?? now)) / 1000);
    this._metersAt = now;
    for (const [name, , { meter } = {}] of model?.items.flatMap((it) => it.well ?? []) ?? []) {
      if (meter == null) continue;
      const shown = this.meters.get(name) ?? meter;
      const next = Math.abs(meter - shown) < 0.002 ? meter : shown + (meter - shown) * (1 - Math.exp(-dt * METER_EASE));
      if (next !== shown) this._last = '';
      this.meters.set(name, next);
    }
  }

  /** Scrolls the menu just far enough that item `id` shows (a thumbstick stepped onto it). */
  scrollToShow(id) {
    const r = this.rects.find((q) => q.id === id);
    if (!r || !this.view) return;
    if (r.y < this.view.y0) this.scrollBy(r.y - this.view.y0);
    else if (r.y + r.h > this.view.y1) this.scrollBy(r.y + r.h - this.view.y1);
  }

  /** Scrolls the menu `px` down (up when negative), as far as it goes. */
  scrollBy(px) {
    this.scroll = THREE.MathUtils.clamp(this.scroll + px, 0, this.maxScroll ?? 0);
  }

  /**
   * `model`: the menu (menuModel, debugModel) when open, else null; `hoverId`: the item pointed
   * at, or 'toggle'; `highlight`: a bright rim (held or pointed at).
   */
  draw(model, hoverId, highlight = false) {
    this._easeMeters(model);
    // (a log counts by its version: its lines aren't compared every frame)
    const sig = JSON.stringify([ui.id, model, hoverId, highlight, Math.round(this.scroll), this.canvas.width, this.canvas.height, this.corner, this.handleHot], (k, v) => (k === 'log' || k === 'graph' ? undefined : v)); // (the log and graph change with logVersion / graphVersion)
    if (sig === this._last) return;
    this._last = sig;
    this.isOpen = !!model;
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    // Panel is sized to its content, as tall as it may be (the rest of the canvas stays
    // transparent); closed, just the button.
    const bx = this.button.x, bw = W - 2 * bx, top = this.button.y + MENU_BTN + 30; // (the buttons line up with the gear, as on the other panels)
    const closed = 2 * MENU_PAD + MENU_BTN;
    // a log shows as many lines as it has, from LOG_MIN_LINES up to as many as fit the room left
    this._logLines = 0;
    const room = H - 12 - 34 - top - (model ? this._itemsHeight(ctx, model.items, bw) : 0);
    this._logLines = Math.max(LOG_MIN_LINES, Math.floor(room / LOG_LINE));
    const itemsH = model ? this._itemsHeight(ctx, model.items, bw) : 0;
    this.box = model ? { x: 6, y: 6, w: W - 12, h: Math.min(H - 12, top + itemsH + 34) } : { x: 6, y: 6, w: closed, h: closed };
    this.view = { y0: top - 6, y1: this.box.y + this.box.h - 20 };
    this.maxScroll = Math.max(0, top + itemsH - this.view.y1);
    this.scroll = THREE.MathUtils.clamp(this.scroll, 0, this.maxScroll);
    panelFrame(ctx, this, this.box, highlight);
    toggleButton(ctx, this, this.icon, hoverId === 'toggle');
    this.rects = [];
    if (model) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ui.strong;
      ctx.font = TITLE_FONT(this);
      const tx = this.button.x + MENU_BTN + 24;
      ctx.fillText(fit(ctx, model.title, W - MENU_PAD - tx - this._gripPx), tx, this.button.y + MENU_BTN / 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, this.view.y0, W, this.view.y1 - this.view.y0);
      ctx.clip();
      this._drawItems(ctx, model.items, bx, top - this.scroll, bw, hoverId);
      ctx.restore();
      if (this.maxScroll > 0) {
        // the scroll bar, at the right: how much shows, and where
        const span = this.view.y1 - this.view.y0, thumb = Math.max(40, (span * span) / (span + this.maxScroll));
        const ty = this.view.y0 + (span - thumb) * (this.scroll / this.maxScroll);
        roundRect(ctx, W - 23, ty, 8, thumb, 4); // (in the margin, right of the buttons)
        ctx.fillStyle = ui.ink(0.35);
        ctx.fill();
      }
      this._drawResizeHandle(ctx);
    }
    this.texture.needsUpdate = true;
  }

  /** The height of `items` drawn `w` wide: their buttons, open dropdowns' choices and open sections. */
  _itemsHeight(ctx, items, w) {
    return items.reduce((sum, it) => {
      if (it.well) return sum + layoutWell(it.well, w).h + BUTTON_GAP;
      sum += BUTTON_H + BUTTON_GAP;
      if (it.dropdown?.open) {
        const { options } = it.dropdown;
        sum += Math.ceil(options.length / optionColumns(ctx, options, w - OPTION_INDENT)) * (OPTION_H + OPTION_GAP);
      }
      if (it.section?.open) {
        if (it.section.table) sum += guideHeight(it.section, w - OPTION_INDENT);
        sum += it.section.wrap ? layoutWell(it.section.rows, w - OPTION_INDENT).h + BUTTON_GAP : wellHeight(it.section, this._logLength(it.section));
        sum += this._itemsHeight(ctx, it.section.items, w - OPTION_INDENT);
      }
      return sum;
    }, 0);
  }

  /** How many lines a section's log shows (at least one: "No log output yet"; none while measuring the room). */
  _logLength(section) {
    return section.log && this._logLines ? Math.max(1, Math.min(section.log.length, this._logLines)) : 0;
  }

  /**
   * `items` from (x, y), `w` wide, each followed by its open dropdown's choices, or its open
   * section's readouts, entries and Controls guide (indented). Returns the next y.
   */
  _drawItems(ctx, items, x, y, w, hoverId) {
    for (const it of items) {
      if (it.well) {
        // (Performance's readouts: a well of its own, nothing to press)
        const laid = layoutWell(it.well, w);
        drawWell(ctx, { x, y, w, h: laid.h }, laid, (name) => this.meters.get(name));
        y += laid.h + BUTTON_GAP;
        continue;
      }
      y = this._drawItem(ctx, it, x, y, w, hoverId);
      if (it.dropdown?.open) y = this._drawOptions(ctx, it.dropdown.options, x + OPTION_INDENT, y, w - OPTION_INDENT, hoverId);
      if (it.section?.open) {
        if (it.section.wrap) {
          // (About: values wrapped onto as many lines as they take)
          const laid = layoutWell(it.section.rows, w - OPTION_INDENT);
          drawWell(ctx, { x: x + OPTION_INDENT, y, w: w - OPTION_INDENT, h: laid.h }, laid);
          y += laid.h + BUTTON_GAP;
        } else if (it.section.rows) y = this._drawRows(ctx, it.section.rows, x + OPTION_INDENT, y, w - OPTION_INDENT);
        if (it.section.graph) y = this._drawGraph(ctx, it.section, x + OPTION_INDENT, y, w - OPTION_INDENT);
        if (it.section.log) y = this._drawLog(ctx, it.section.log, x + OPTION_INDENT, y, w - OPTION_INDENT);
        y = this._drawItems(ctx, it.section.items, x + OPTION_INDENT, y, w - OPTION_INDENT, hoverId);
        if (it.section.table) y = this._drawGuide(ctx, it.section, x + OPTION_INDENT, y, w - OPTION_INDENT) + BUTTON_GAP; // (Controls: its settings, then the guide)
      }
    }
    return y;
  }

  /** One menu button at (bx, y), `bw` wide. Returns the next y. */
  _drawItem(ctx, it, bx, y, bw, hoverId) {
    const bh = BUTTON_H;
    const hover = it.id === hoverId && !it.disabled;
    roundRect(ctx, bx, y, bw, bh, 20); // (physics-sandbox's 18 at its 62-px rows, to this one's 70)
    ctx.fillStyle = it.disabled
      ? ui.ink(0.04)
      : hover
        ? ui.accent(0.42)
        : it.accent
          ? ui.accent(0.25)
          : ui.ink(0.10);
    ctx.fill();
    ctx.strokeStyle = hover ? ui.accent() : ui.ink(0.16); // (lit: the focus blue; else outlined, as every project's)
    ctx.lineWidth = hover ? 4 : 2;
    ctx.stroke();
    // icon on the left, then the label (left-aligned), optional sub-text on the right
    const iconSize = 46;
    drawMenuItemIcon(ctx, it.icon, bx + 22 + iconSize / 2, y + bh / 2, iconSize, { alpha: it.disabled ? 0.45 : 1 });
    const tx = bx + 22 + iconSize + 18;
    let right = bx + bw - 28;
    const trailing = trailingIcon(it);
    if (trailing) {
      // a submenu: Back's arrow, mirrored; a dropdown or section: a chevron. At the far right, the icons' size
      drawMenuItemIcon(ctx, trailing, bx + bw - 22 - iconSize / 2, y + bh / 2, iconSize, { alpha: it.disabled ? 0.45 : 1 });
      right = bx + bw - 22 - iconSize - 18;
    }
    ctx.textBaseline = 'middle';
    let track = null;
    if (it.slider) {
      // slider: the label, then the track against the right edge, SLIDER_TRACK long
      const { min, max, value } = it.slider;
      track = { x0: bx + bw - 34 - SLIDER_TRACK, x1: bx + bw - 34, min, max, step: it.slider.step ?? 1 };
      const ty = y + bh / 2;
      const kx = track.x0 + ((value - min) / (max - min)) * (track.x1 - track.x0);
      ctx.save();
      if (it.disabled) ctx.globalAlpha *= 0.45;
      ctx.lineCap = 'round';
      ctx.lineWidth = 10;
      ctx.strokeStyle = ui.ink(0.25);
      ctx.beginPath(); ctx.moveTo(track.x0, ty); ctx.lineTo(track.x1, ty); ctx.stroke();
      ctx.strokeStyle = ui.accent();
      ctx.beginPath(); ctx.moveTo(track.x0, ty); ctx.lineTo(kx, ty); ctx.stroke();
      ctx.fillStyle = ui.strong;
      ctx.beginPath(); ctx.arc(kx, ty, 17, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      right = track.x0 - 24;
    }
    if (it.sub) {
      ctx.font = '400 24px system-ui, -apple-system, Segoe UI, sans-serif';
      const sub = fit(ctx, it.sub, bw * 0.3);
      ctx.textAlign = 'right';
      ctx.fillStyle = ui.ink(0.55);
      ctx.fillText(sub, right, y + bh / 2);
      right -= ctx.measureText(sub).width + 24;
    }
    ctx.font = '500 34px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = it.disabled ? ui.ink(0.4) : ui.strong;
    // "Name: Value": the name on the left, the value against the right edge
    const { name, value } = splitLabel(it.label);
    ctx.fillText(fit(ctx, name, right - tx), tx, y + bh / 2);
    if (isToggle(it)) {
      ctx.save();
      if (it.disabled) ctx.globalAlpha *= 0.45;
      drawSwitch(ctx, right, y + bh / 2, value === 'On');
      ctx.restore();
    } else if (value) {
      const room = right - tx - ctx.measureText(name).width - 30;
      ctx.textAlign = 'right';
      ctx.fillText(fit(ctx, value, room), right, y + bh / 2);
    }
    ctx.textAlign = 'center';
    if (!it.disabled) this.rects.push({ id: it.id, x: bx, y, w: bw, h: bh, track });
    return y + bh + BUTTON_GAP;
  }

  /**
   * An open dropdown's choices, two to a row from (x, y): the current one lit and ticked, the ones
   * this device can't use dimmed (and not pointable). Returns the next y.
   */
  _drawOptions(ctx, options, x, y, w, hoverId) {
    const cols = (this.optionCols = optionColumns(ctx, options, w)); // (kept for the stick's steps: engine.js _xrMenuStep)
    const ow = (w - (cols - 1) * OPTION_GAP) / cols;
    options.forEach((option, i) => {
      const ox = x + (i % cols) * (ow + OPTION_GAP), oy = y + Math.floor(i / cols) * (OPTION_H + OPTION_GAP);
      const hover = option.id === hoverId && !option.disabled;
      ctx.globalAlpha = option.disabled ? 0.4 : 1;
      roundRect(ctx, ox, oy, ow, OPTION_H, 14);
      ctx.fillStyle = hover ? ui.accent(0.42) : option.selected ? ui.accent(0.28) : ui.ink(0.05);
      ctx.fill();
      ctx.strokeStyle = hover ? ui.accent(0.9) : option.selected ? ui.accent(0.7) : ui.ink(0.12);
      ctx.lineWidth = hover ? 4 : 2;
      ctx.stroke();
      let tx = ox + 18;
      if (option.icon) {
        drawMenuItemIcon(ctx, option.icon, tx + OPTION_ICON / 2, oy + OPTION_H / 2, OPTION_ICON, { alpha: ctx.globalAlpha });
        tx += OPTION_ICON + 14;
      }
      if (option.selected) drawMenuItemIcon(ctx, 'check', ox + ow - 18 - CHECK / 2, oy + OPTION_H / 2, CHECK, { alpha: ctx.globalAlpha });
      ctx.font = OPTION_FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ui.strong;
      ctx.fillText(fit(ctx, option.label, ox + ow - 18 - tx - (option.selected ? CHECK + 10 : 0)), tx, oy + OPTION_H / 2);
      ctx.globalAlpha = 1;
      if (!option.disabled) this.rects.push({ id: option.id, x: ox, y: oy, w: ow, h: OPTION_H });
    });
    return y + Math.ceil(options.length / cols) * (OPTION_H + OPTION_GAP);
  }

  /** Key / value readouts in a box from (x, y), `w` wide: keys dimmed, values in monospace. Returns the next y. */
  _drawRows(ctx, rows, x, y, w) {
    const h = 2 * WELL_PAD + rows.length * KV_ROW;
    well(ctx, x, y, w, h);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = KV_FONT;
    const keyW = Math.min(w * 0.45, Math.max(0, ...rows.map(([k]) => ctx.measureText(k).width)));
    const vx = x + WELL_PAD + keyW + 24;
    rows.forEach(([k, v], i) => {
      const cy = y + WELL_PAD + (i + 0.5) * KV_ROW;
      ctx.font = KV_FONT;
      ctx.fillStyle = ui.muted;
      ctx.fillText(fit(ctx, k, keyW), x + WELL_PAD, cy);
      ctx.font = MONO_FONT;
      ctx.fillStyle = ui.text;
      ctx.fillText(fit(ctx, v, x + w - WELL_PAD - vx), vx, cy);
    });
    return y + h + BUTTON_GAP;
  }

  /** Debug → Graphs: the block counts' line graph (drawPopGraph) and its legend in a box from (x, y), `w` wide. Returns the next y. */
  _drawGraph(ctx, section, x, y, w) {
    const history = section.graph, view = section.graphView;
    well(ctx, x, y, w, GRAPH_BOX_H);
    drawPopGraph(ctx, history, { x: x + WELL_PAD, y: y + WELL_PAD, w: w - 2 * WELL_PAD, h: GRAPH_H, font: 24, turns: view.turns, zoom: view.zoom, style: section.graphStyle });
    const now = history.latest(), colW = (w - 2 * WELL_PAD) / GRAPH_LEGEND_COLS;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    GRAPH_SERIES.forEach((s, i) => {
      const lx = x + WELL_PAD + (i % GRAPH_LEGEND_COLS) * colW, ly = y + WELL_PAD + GRAPH_H + 10 + (Math.floor(i / GRAPH_LEGEND_COLS) + 0.5) * GRAPH_LEGEND_ROW;
      drawToolIcon(ctx, { id: s.id, block: s.id }, lx + 14, ly, 30, section.graphStyle);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 5;
      ctx.setLineDash(s.critter ? [] : [10, 6]);
      ctx.beginPath();
      ctx.moveTo(lx + 34, ly);
      ctx.lineTo(lx + 58, ly);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = KV_FONT;
      ctx.fillStyle = ui.text;
      const label = `${s.name} `;
      ctx.fillText(fit(ctx, label, colW - 120), lx + 66, ly);
      ctx.font = MONO_FONT;
      ctx.fillStyle = ui.muted;
      ctx.fillText(String(now[s.id]), lx + 66 + Math.min(ctx.measureText(label).width + 4, colW - 120), ly);
    });
    return y + GRAPH_BOX_H + BUTTON_GAP;
  }

  /** The log's newest lines in a box from (x, y), `w` wide, coloured by level. Returns the next y. */
  _drawLog(ctx, log, x, y, w) {
    const n = this._logLength({ log });
    const h = 2 * WELL_PAD + n * LOG_LINE;
    well(ctx, x, y, w, h);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = MONO_FONT;
    const maxW = w - 2 * WELL_PAD;
    if (!log.length) {
      ctx.fillStyle = ui.muted;
      ctx.fillText('No log output yet', x + WELL_PAD, y + WELL_PAD + LOG_LINE / 2);
    }
    log.slice(-n).forEach((e, i) => {
      const cy = y + WELL_PAD + (i + 0.5) * LOG_LINE;
      ctx.fillStyle = ui.muted;
      const t = `${e.t} `;
      ctx.fillText(t, x + WELL_PAD, cy);
      const tw = ctx.measureText(t).width;
      ctx.fillStyle = LOG_COLORS[e.level] ?? LOG_COLORS.log;
      ctx.fillText(fit(ctx, e.text, maxW - tw), x + WELL_PAD + tw, cy);
    });
    return y + h + BUTTON_GAP;
  }

  /** Options → Controls: the input in use drawn and labelled (controlsGuide.js), `w` wide from (x, y). Returns its bottom y. */
  _drawGuide(ctx, section, x, y, w) {
    const guide = guideOf(section.table, section.input);
    const h = guideHeight(section, w) - BUTTON_GAP;
    well(ctx, x, y, w, h);
    // (the image loads after the first draw: then drawn again)
    const img = guideImage(guide, w - 2 * WELL_PAD, () => (this._last = ''));
    if (img.complete && img.naturalWidth) ctx.drawImage(img, x + WELL_PAD, y + WELL_PAD, w - 2 * WELL_PAD, h - 2 * WELL_PAD);
    return y + h;
  }

  /** uv from a raycast hit -> item id (or null). */
  hitTest(uv) {
    const px = uv.x * this.canvas.width;
    const py = (1 - uv.y) * this.canvas.height;
    if (!this.view || py < this.view.y0 || py > this.view.y1) return null; // (scrolled out of view)
    const r = this.rects.find((r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
    return r ? r.id : null;
  }

  /** For a slider item: the value under uv (clamped to the track, snapped to its step), else null. */
  sliderValueAt(uv, id) {
    const r = this.rects.find((q) => q.id === id);
    if (!r?.track) return null;
    const { x0, x1, min, max, step } = r.track;
    const t = Math.min(1, Math.max(0, (uv.x * this.canvas.width - x0) / (x1 - x0)));
    return Math.round((min + t * (max - min)) / step) * step;
  }

  /** Whether `uv` is over slider item `id`'s track (not its label): what the gaze can set. */
  onSliderTrack(uv, id) {
    const r = this.rects.find((q) => q.id === id);
    return !!r?.track && uv.x * this.canvas.width >= r.track.x0 - 30;
  }

  /** True when `uv` is on the visible panel (not the transparent rest of the canvas). */
  contains(uv) {
    return this.inBox(uv);
  }
}

/**
 * The View panel for XR, like the windowed one: a single button, the monitor, that leaves XR
 * for the Normal view. Docked on the left controller at first (see Engine's XR panels).
 */
export class ViewPanel extends CanvasPanel {
  constructor() {
    const size = 2 * RH_PAD + RH_BTN;
    super(size, size, size * PX_TO_M);
    this.mesh.name = 'xr-view';
    this.button = { x: RH_PAD, y: RH_PAD, w: RH_BTN, h: RH_BTN };
    this.box = { x: 0, y: 0, w: size, h: size };
    this._last = '';
  }

  /** `hot`: the button is pointed at. */
  draw(hot) {
    const sig = `${ui.id}|${hot}`;
    if (sig === this._last) return;
    this._last = sig;
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    panelFrame(ctx, this, this.box);
    toggleButton(ctx, this, 'monitor', hot);
    this.texture.needsUpdate = true;
  }
}

function fit(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

/**
 * Performance and Debug for XR, like the windowed panels and drawn by the same template as Options
 * (MenuPanel) from the same models (perf.js, debugModel.js): the button (top left) opens or closes
 * it (closed, only the button shows). Docked (on the left controller at first) or free (see
 * Engine's XR panels); resized from its corner handle (bottom right free, top right docked).
 * Debug's log fills the room the panel has.
 */
export class SidePanel extends MenuPanel {
  /** The id of the control under `uv` ('toggle': the panel's button; a section's button), else null. */
  hitTest(uv) {
    if (this.onToggle(uv)) return 'toggle';
    return this.isOpen ? super.hitTest(uv) : null;
  }
}
