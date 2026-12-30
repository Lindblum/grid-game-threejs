import { ABOUT_LINKS, LINK_PREFIX, aboutRows } from './about.js';
import { CONTROL_SCHEMAS } from './controls.js';
import { CAMERA_TOGGLES, cameraItems } from '../eye/options.js';
import { gamepadItem } from '../gamepads.js';
import { GRIDS, GRID_IDS } from './grids.js';
import { MATERIALS } from './geometry.js';
import { PERFORMANCE_TOGGLE } from './perf.js';
import { THEMES, themeOptions } from './theme.js';
// The Options menu model, shared by the DOM panel (top-left, under its gear button) and the
// canvas panel (XR, docked to the left controller). Opening it pauses the game.
// Screens (state.menu): 'main' (Options), and File's 'load' and 'save'.

export const PAGE_SIZE = 5;

export function formatDate(ms) {
  try {
    return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/** "My Castle.json" -> "My Castle" */
export function displayName(fileName) {
  return fileName.replace(/\.json$/i, '');
}

export const GAME_TITLE = 'Grid Game';

/**
 * Options → Speed: a multiplier from 1x to 4x in steps of 0.25. 1x is `turnsPerMinute` (60) turns a minute,
 * so a turn lasts 60 / (turnsPerMinute * speed) seconds.
 */
/** Options → Speed: a multiplier, 0x (the simulation stands still) to 4x in steps of 0.25x; 1x is 60 turns a minute. */
export const SPEED = Object.freeze({ min: 0, max: 4, step: 0.25, default: 1, turnsPerMinute: 60 });

/** Options → Accessibility → Text Size: a multiplier on the page UI's text, 75% to 200% in steps of 25%. */
export const TEXT_SIZE = Object.freeze({ min: 0.75, max: 2, step: 0.25, default: 1 });
/** Options → Display → Brightness: a multiplier on the scene's lights, 50% to 200% in steps of 10%. */
export const BRIGHTNESS = Object.freeze({ min: 0.5, max: 2, step: 0.1, default: 1 });
/** Options → Display → XR Resolution: the headset's framebuffer scale (1 = the browser's recommended size; pixels drawn go with its square). */
export const XR_RESOLUTION = Object.freeze({ min: 0.5, max: 1, step: 0.05, default: 1 });

/** Options → Accessibility → Music and Volume (the sound effects'): a volume, 0% (off) to 100% in steps of 10%. */
export const VOLUME = Object.freeze({ min: 0, max: 1, step: 0.1, default: 1 });

/** Options → Accessibility → Camera Speed: a multiplier on how fast the camera turns (mouse and stick), 10% to 150%. */
export const CAMERA_SPEED = Object.freeze({ min: 0.1, max: 1.5, step: 0.1, default: 1 });
/** Options → Controls → Gyro Sensitivity: how far the camera turns for a turn of the gamepad (as archery-threejs's). */
export const GYRO_SENSITIVITY = Object.freeze({ min: 0.25, max: 3, step: 0.25, default: 1 });
/** Options → Display, for the 3D: SBS views: 3D Depth (a multiplier on the eyes' separation: 0 flat) and 3D Convergence (how far away, in metres, things sit at the screen's depth), as in threejs-ui. */
export const STEREO_DEPTH = Object.freeze({ min: 0, max: 2, step: 0.1, default: 1 });
export const STEREO_CONVERGENCE = Object.freeze({ min: 0.5, max: 20, step: 0.5, default: 10 });
/** Options → Accessibility → Vibration: how strong the controllers' haptics are, 0 (off) to 2 (1: as made). */
export const VIBRATION = Object.freeze({ min: 0, max: 2, step: 0.1, default: 1 }); // (above 100%: every buzz stronger, up to the controller's most)

/** Options → Background, in the order its dropdown lists them (passthrough last). */
export const BACKGROUNDS = ['solid', 'skybox', 'passthrough'];
const BACKGROUND_LABELS = { solid: 'Solid', skybox: 'Skybox', passthrough: 'Passthrough (XR Only)' };
const BACKGROUND_ICONS = { solid: 'bgSolid', skybox: 'bgSky', passthrough: 'bgPass' };

/**
 * Options → Display → View Mode, in dropdown order (from 4d-viewer-threejs). Normal and 3D: SBS
 * (Half, for 3D TVs; Full, for phone viewers like Cardboard) are windowed; the rest are XR sessions. Phones get the phone views, headsets and PCs with a
 * headset the HMD one.
 */
export const VIEWS = ['normal', 'sbs', 'sbsFull', 'hmd', 'phoneAR', 'phoneViewer'];
export const XR_VIEWS = ['hmd', 'phoneAR', 'phoneViewer'];
/** The windowed stereo views (engine.js _renderSideBySide): 3D Depth and 3D Convergence set their eyes. */
export const SCREEN_STEREO_VIEWS = ['sbs', 'sbsFull'];
const VIEW_LABELS = {
  normal: 'Normal',
  sbs: '3D: SBS (Half)',
  sbsFull: '3D: SBS (Full)',
  hmd: 'XR: HMD Stereo',
  phoneAR: 'XR: Phone AR',
  phoneViewer: 'XR: Phone Viewer',
};
export const VIEW_ICONS = { normal: 'monitor', sbs: 'monitorSbs', sbsFull: 'monitorSbsFull', hmd: 'xr', phoneAR: 'phone', phoneViewer: 'phoneViewer' };

/**
 * The views this device can show. `env`: { phone, headset, xrSupported }.
 * A headset browser's own window can't show the 3D views usefully, so not there.
 */
export function availableViews(env) {
  return VIEWS.filter((view) => {
    if (SCREEN_STEREO_VIEWS.includes(view)) return !env.headset;
    if (view === 'hmd') return !env.phone && env.xrSupported;
    if (view === 'phoneAR' || view === 'phoneViewer') return env.phone;
    return true;
  });
}

/** The view showing now: derived from the session, so the menu can never disagree with it. */
export function currentView(state) {
  if (!state.inXR) return state.screenView;
  return state.phone ? (state.phoneStereo ? 'phoneViewer' : 'phoneAR') : 'hmd';
}

/**
 * A label's setting name and its value, split at the first ": ". The menus draw the name on the
 * left and the value against the right edge.
 */
export function splitLabel(label) {
  const at = label.indexOf(': ');
  return at < 0 ? { name: label, value: '' } : { name: label.slice(0, at + 1), value: label.slice(at + 2) };
}

export const PICK_PREFIX = 'pick:';

/**
 * A dropdown: the button shows the current choice and, when it is the open one
 * (`state.dropdown`), lists every choice beneath it (from xr-music-threejs). Choosing
 * one sends "pick:<id>:<choice>". `unavailable(choice)`: why that choice can't be picked
 * here, if it can't (it is listed disabled, the reason as its tooltip).
 */
function dropdown(state, id, choices, current, labels, icons, unavailable = () => null) {
  return {
    open: state.dropdown === id,
    options: choices.map((choice) => {
      const reason = unavailable(choice);
      return {
        id: `${PICK_PREFIX}${id}:${choice}`,
        label: labels[choice],
        icon: icons[choice],
        selected: choice === current,
        ...(reason && { disabled: true, title: reason }),
      };
    }),
  };
}

/** "pick:<id>:<choice>" -> { id, choice }, else null. */
export function parsePick(id) {
  if (!id.startsWith(PICK_PREFIX)) return null;
  const [dropdownId, choice] = id.slice(PICK_PREFIX.length).split(':');
  return { id: dropdownId, choice };
}

/** Whether dropdown choice `id` ("pick:…") is listed disabled in `model` (open or not). */
export function isDisabledChoice(model, id) {
  const all = (items) => items.flatMap((it) => [...(it.dropdown?.options ?? []), ...all(it.section?.items ?? [])]);
  return all(model.items).some((o) => o.id === id && o.disabled);
}

/** The Options panel's own button (the gear, top left), as a focusable entry: pressed, it closes Options. */
export const MENU_TOGGLE = 'toggle';

/**
 * The menu's focusable entries in order: the panel's gear (MENU_TOGGLE, top left: lit first as
 * Options opens), then its enabled items, each followed by its open dropdown's choices or its open
 * section's entries (for keyboard and gamepad navigation, which wrap round from the last to the gear).
 */
export function focusables(model) {
  return [{ id: MENU_TOGGLE }, ...focusableItems(model.items)];
}

/** Windowed, the Performance panel's button comes last: the keys' and the gamepad's way to it (in XR it's pointed at). */
export const pageFocusables = (model) => [...focusables(model), { id: PERFORMANCE_TOGGLE }];

/**
 * Where each of `items` (focusables(model), or pageFocusables) is drawn, for stepCell: an open dropdown's choices
 * `cols` to a row, everything else a row of its own. { row, x, choice (whether it's a dropdown's) }.
 */
export function focusCells(model, items, cols = 2) {
  const at = new Map();
  const walk = (list) => {
    for (const it of list) {
      if (it.dropdown?.open) it.dropdown.options.forEach((o, i) => at.set(o.id, { row: `${it.id}:${Math.floor(i / cols)}`, x: i % cols, choice: true }));
      if (it.section?.open) walk(it.section.items);
    }
  };
  walk(model.items);
  return items.map((it) => at.get(it.id) ?? { row: it.id, x: 0, choice: false });
}

/** A section's links (About's Source), as focusable entries. */
const sectionLinks = (section) => Object.values(section.links ?? {}).map((href) => ({ id: `${LINK_PREFIX}${href}` }));

function focusableItems(items) {
  return items.flatMap((it) =>
    it.disabled
      ? []
      : [it, ...(it.dropdown?.open ? it.dropdown.options.filter((o) => !o.disabled) : []), ...(it.section?.open ? [...focusableItems(it.section.items), ...sectionLinks(it.section)] : [])],
  );
}

/** The id of the open section that `id` is (the button of, or) inside, else null. */
export function sectionOf(model, id) {
  const open = model.items.find((it) => it.section?.open);
  if (!open) return null;
  return open.id === id || [...focusableItems(open.section.items), ...sectionLinks(open.section)].some((it) => it.id === id) ? open.id : null;
}

/** Why this device can't show `view` (see availableViews). */
function viewUnavailableReason(view, state) {
  if (SCREEN_STEREO_VIEWS.includes(view)) return `A headset’s browser can’t show ${VIEW_LABELS[view]}`;
  if (view === 'phoneAR' || view === 'phoneViewer') return 'Needs a phone';
  if (state.phone) return 'Needs a headset';
  return 'WebXR isn’t available here. Open the game in a headset browser over HTTPS for XR.';
}

/** Options → Display → Theme: the menus' colours (theme.js); `state.themeShown`: the one shown, the system's light or dark until one's chosen. */
const THEME_LABELS = Object.fromEntries(themeOptions().map((t) => [t.value, t.label]));
const THEME_ICONS = Object.fromEntries(themeOptions().map((t) => [t.value, t.icon]));
function themeItem(state) {
  return {
    id: 'theme',
    label: `Theme: ${THEME_LABELS[state.themeShown]}`,
    icon: 'theme',
    title: "The menus' colours (until you choose, your system's light or dark)",
    dropdown: dropdown(state, 'theme', THEMES, state.themeShown, THEME_LABELS, THEME_ICONS),
  };
}

/** Options → Display → View Mode: a dropdown of every view, the ones this device can't show disabled. */
function viewItem(state) {
  const view = currentView(state);
  const views = state.views ?? [view];
  return {
    id: 'view',
    label: `View Mode: ${VIEW_LABELS[view]}`,
    icon: VIEW_ICONS[view],
    dropdown: dropdown(state, 'view', VIEWS, view, VIEW_LABELS, VIEW_ICONS, (v) => (views.includes(v) ? null : viewUnavailableReason(v, state))),
  };
}

/**
 * Options → Display → Background: a solid colour, the sky panorama, or passthrough (see-through in XR),
 * which needs a browser with AR sessions (Quest Browser) or a phone (its camera).
 */
function background(state) {
  const current = BACKGROUNDS.includes(state.background) ? state.background : 'solid';
  const passthrough = state.xrAR || state.phone;
  return {
    id: 'background',
    label: `Background: ${BACKGROUND_LABELS[current]}`,
    icon: BACKGROUND_ICONS[current],
    dropdown: dropdown(state, 'background', BACKGROUNDS, current, BACKGROUND_LABELS, BACKGROUND_ICONS, (b) =>
      b === 'passthrough' && !passthrough ? 'Passthrough needs an XR headset or a phone camera' : null,
    ),
  };
}

const BACK = { id: 'back', label: 'Back', icon: 'back' };

const GRID_LABELS = Object.fromEntries(GRID_IDS.map((id) => [id, GRIDS[id].name]));
export const GRID_ICONS = { to: 'gridTo', rd: 'gridRd', cube: 'gridCube', hex: 'gridHex' };

/** Options → File → New: a dropdown of the grid modes (grids.js); picking one starts a new world in it. */
function newItem(state) {
  return { id: 'new', label: 'New', icon: 'new', dropdown: dropdown(state, 'new', GRID_IDS, state.gridMode, GRID_LABELS, GRID_ICONS) };
}

const MATERIAL_LABELS = { solid: 'Solid', simple: 'Simple', procedural: 'Procedural' };
const MATERIAL_ICONS = { solid: 'matSolid', simple: 'matSimple', procedural: 'matProcedural' };

/** Options → Display → Materials: how detailed the block surfaces are, from cheapest to richest (geometry.js MATERIALS). */
function materialsItem(state) {
  const current = MATERIALS.includes(state.materials) ? state.materials : 'procedural';
  return {
    id: 'materials',
    label: `Materials: ${MATERIAL_LABELS[current]}`,
    icon: MATERIAL_ICONS[current],
    dropdown: dropdown(state, 'materials', MATERIALS, current, MATERIAL_LABELS, MATERIAL_ICONS),
  };
}

/** Options → Display: graphics / performance settings. */
function displayItems(state) {
  const stereo = !state.inXR && SCREEN_STEREO_VIEWS.includes(state.screenView);
  return [
    themeItem(state),
    viewItem(state),
    // 3D views: how strong, and at what distance the screen is (only those views have them)
    {
      id: 'stereoDepth',
      label: `3D Depth: ${Math.round(state.stereoDepth * 100)}%`,
      icon: 'stereoDepth',
      slider: { min: STEREO_DEPTH.min, max: STEREO_DEPTH.max, step: STEREO_DEPTH.step, value: state.stereoDepth },
      disabled: !stereo,
      title: stereo ? 'How far apart the eyes are: more for stronger 3D, 0% for flat' : 'Needs a 3D View Mode',
    },
    {
      id: 'stereoConvergence',
      label: `3D Convergence: ${state.stereoConvergence.toFixed(1)} m`,
      icon: 'stereoConvergence',
      slider: { min: STEREO_CONVERGENCE.min, max: STEREO_CONVERGENCE.max, step: STEREO_CONVERGENCE.step, value: state.stereoConvergence },
      disabled: !stereo,
      title: stereo
        ? "The distance that sits at the screen's depth: nearer comes out of the screen, farther goes behind it"
        : 'Needs a 3D View Mode',
    },
    background(state),
    { id: 'vsync', label: `VSync: ${state.vsync ? 'On' : 'Off'}`, icon: state.vsync ? 'vsyncOn' : 'vsyncOff', toggle: true },
    {
      id: 'xrResolution',
      // (set when an XR session starts: a change shows from the next one)
      label: `XR Resolution: ${Math.round(state.xrResolution * 100)}%${state.xrResolutionActive != null && state.xrResolution !== state.xrResolutionActive ? ' (on release)' : ''}`,
      icon: 'xrResolution',
      slider: { min: XR_RESOLUTION.min, max: XR_RESOLUTION.max, step: XR_RESOLUTION.step, value: state.xrResolution },
      disabled: !state.inXR,
      title: state.inXR ? "The headset's resolution: lower draws faster" : 'Needs an XR View Mode',
    },
    {
      id: 'brightness',
      label: `Brightness: ${Math.round(state.brightness * 100)}%`,
      icon: 'brightness',
      slider: { min: BRIGHTNESS.min, max: BRIGHTNESS.max, step: BRIGHTNESS.step, value: state.brightness },
    },
    materialsItem(state),
    {
      id: 'rendering',
      label: `Rendering: ${state.smoothRendering ? 'Smooth' : 'Blocky'}`,
      icon: state.smoothRendering ? 'renderSmooth' : 'renderBlocky',
      toggle: true,
    },
    { id: 'ao', label: `Ambient Occlusion: ${state.ambientOcclusion ? 'On' : 'Off'}`, icon: state.ambientOcclusion ? 'aoOn' : 'aoOff', toggle: true },
    { id: 'refraction', label: `Refraction: ${state.refraction ? 'On' : 'Off'}`, icon: state.refraction ? 'refractionOn' : 'refractionOff', toggle: true },
    { id: 'fog', label: `Fog: ${state.fog ? 'On' : 'Off'}`, icon: state.fog ? 'fogOn' : 'fogOff', toggle: true },
    { id: 'showHealth', label: `Show Health: ${state.showHealth ? 'On' : 'Off'}`, icon: state.showHealth ? 'healthOn' : 'healthOff', toggle: true },
    {
      id: 'antialias',
      label: `Anti-aliasing: ${state.antialias ? 'On' : 'Off'}`,
      icon: state.antialias ? 'aaOn' : 'aaOff',
      toggle: true,
      ...(state.antialias !== state.antialiasActive && { sub: 'on reload' }), // (fixed when the page loads)
    },
  ];
}

/**
 * Options → Accessibility: the game's own settings first, then every project's (threejs-ui): the Volume (sound effects; Music above it),
 * Vibration, Text Size and XR Control Guides. The game's: its speed, how fast
 * the camera turns, which way each camera orbits (Observer controls, and Creature controls: Normal or Invert),
 * Direction Guides (Creature controls' step lines and dots, aimed Eat / Excrete's; G) and View Internal (creatures'
 * inventories) on / off.
 */
function accessibilityItems(state) {
  const camera = (id, name, invert) => ({ id, label: `${name}: ${invert ? 'Invert' : 'Normal'}`, icon: invert ? 'cameraInvert' : 'cameraNormal', toggle: true });
  const volume = (id, name, v, on, off) => ({
    id,
    label: `${name}: ${v > 0 ? `${Math.round(v * 100)}%` : 'Off'}`,
    icon: v > 0 ? on : off,
    slider: { min: VOLUME.min, max: VOLUME.max, step: VOLUME.step, value: v },
  });
  return [
    {
      id: 'speed',
      label: `Speed: ${state.speed}x${state.speed === 0 ? ' (stopped)' : ''}`,
      icon: 'speed',
      slider: { min: SPEED.min, max: SPEED.max, step: SPEED.step, value: state.speed }, // drawn as a slider, not a button
    },
    {
      id: 'cameraSpeed',
      label: `Camera Speed: ${Math.round(state.cameraSpeed * 100)}%`,
      icon: 'cameraNormal',
      slider: { min: CAMERA_SPEED.min, max: CAMERA_SPEED.max, step: CAMERA_SPEED.step, value: state.cameraSpeed },
    },
    camera('observerCamera', 'Observer Camera', state.observerCameraInvert),
    camera('controlCamera', 'Control Camera', state.controlCameraInvert),
    { id: 'directionGuides', label: `Direction Guides: ${state.directionGuides ? 'On' : 'Off'}`, icon: state.directionGuides ? 'guidesOn' : 'guidesOff', toggle: true },
    { id: 'viewInternal', label: `View Internal: ${state.viewInternal ? 'On' : 'Off'}`, icon: state.viewInternal ? 'internalOn' : 'internalOff', toggle: true },
    volume('music', 'Music', state.musicVolume, 'musicOn', 'musicOff'),
    volume('sound', 'Volume', state.soundVolume, 'soundOn', 'soundOff'),
    {
      id: 'vibration',
      label: `Vibration: ${state.vibration > 0 ? `${Math.round(state.vibration * 100)}%` : 'Off'}`,
      icon: state.vibration > 0 ? 'vibrationOn' : 'vibrationOff',
      slider: { min: VIBRATION.min, max: VIBRATION.max, step: VIBRATION.step, value: state.vibration },
    },
    {
      id: 'textSize',
      // (being dragged: the size it'll be, shown here only till it's let go)
      label: `Text Size: ${Math.round((state.textSizeDragged ?? state.textSize) * 100)}%`,
      icon: 'textSize',
      slider: { min: TEXT_SIZE.min, max: TEXT_SIZE.max, step: TEXT_SIZE.step, value: state.textSizeDragged ?? state.textSize },
    },
    { id: 'controllerGuide', label: `XR Control Guides: ${state.controllerGuide ? 'On' : 'Off'}`, icon: state.controllerGuide ? 'controllerGuideOn' : 'controllerGuideOff', toggle: true },
  ];
}

/** Controls → Camera's choices, in list order: [{ value, label, icon, title, disabled }] (eye/options.js). */
export const cameraChoices = (state) => cameraItems(state, state, (choices) => choices)[0].dropdown;

/** A dropdown made of a shared file's choices ({ value, label, icon, title, disabled }): (choices, current) => dropdown `id`, its choices picked by their place. */
const listOf = (state, id) => (choices, current) => ({
  open: state.dropdown === id,
  options: choices.map(({ value, ...choice }, i) => ({ ...choice, id: `${PICK_PREFIX}${id}:${i}`, selected: value === current })),
});

/**
 * Options → Controls: Camera, Camera Tracking (its panel), Head Tracking and Head Turning (eye/options.js;
 * the engine's _headCamera). `state.cameras`, `state.cameraError`: the webcams (useCameraTracking, in App.jsx).
 */
function trackingItems(state) {
  return cameraItems(state, state, listOf(state, 'camera'), { recentre: 'Set Home Position, in Camera Tracking' }).map((item) =>
    state.inXR
      ? { ...item, disabled: true, dropdown: undefined, title: 'Not in XR: the headset follows your head there' }
      : { ...item, toggle: CAMERA_TOGGLES.includes(item.id) || undefined },
  );
}

/**
 * Options → Controls: Gamepad (which one's used: gamepads.js, `state.gamepads` those connected), then a gamepad's gyro turning the camera, beside the right stick (gyro.js), before
 * the Controls guide. `state.gyro`: { supported (WebHID), name (the connected pad, or null), status }.
 */
function controlsItems(state) {
  const gyro = state.gyro ?? {};
  const xr = Boolean(state.inXR);
  const noWebHID = "This browser can't read a gamepad's gyro (it needs WebHID: Chrome or Edge on a computer)";
  return [
    gamepadItem(state.gamepad, state.gamepads, listOf(state, 'gamepad'), xr),
    {
      id: 'gyroTurning',
      label: `Gyro Turning: ${state.gyroTurning ? 'On' : 'Off'}`,
      icon: state.gyroTurning ? 'gyroOn' : 'gyroOff',
      toggle: true,
      disabled: !gyro.supported || xr, // (on first, then Gyro Controller and Gyro Sensitivity)
      title: xr
        ? 'Not in XR: the headset turns you there'
        : gyro.name
          ? 'Turning the controller turns the camera (left / right, up / down), as well as the right stick'
          : gyro.supported
            ? state.gyroTurning ? 'No gyro found yet: Gyro Controller picks one (a PlayStation, PS4-style or Switch Pro controller; not one in Xbox mode)' : 'Turn on, then Gyro Controller picks the gamepad (a PlayStation, PS4-style or Switch Pro controller; not one in Xbox mode)'
            : noWebHID,
    },
    {
      id: 'findGyro',
      label: gyro.name ? `Gyro Controller: ${gyro.name}` : gyro.status ? `Gyro Controller: ${gyro.status}` : 'Gyro Controller',
      icon: 'gyroOn',
      disabled: !gyro.supported || !state.gyroTurning || xr,
      title: !state.gyroTurning && gyro.supported
        ? 'Turn Gyro Turning on first'
        : gyro.supported
          ? "Browsers don't pass a gamepad's gyro on: click here and pick the controller (PlayStation 4 or 5, Switch Pro) to read it directly. Once picked, it's found again by itself"
          : noWebHID,
    },
    {
      id: 'gyroSensitivity',
      label: `Gyro Sensitivity: ${Math.round(state.gyroSensitivity * 100)}%`,
      icon: 'gyroOn',
      slider: { min: GYRO_SENSITIVITY.min, max: GYRO_SENSITIVITY.max, step: GYRO_SENSITIVITY.step, value: state.gyroSensitivity },
      disabled: !gyro.name || !state.gyroTurning || xr,
      title: !state.gyroTurning ? 'Turn Gyro Turning on first' : gyro.name ? 'How far the camera turns for a turn of the controller (100%: as far)' : 'No gyro found in a gamepad',
    },
    ...trackingItems(state),
  ];
}

/** Options → Other: Creative (the blocks to place), Rain and the Debug panel, on / off. */
function otherItems(state) {
  return [
      { id: 'creative', label: `Creative: ${state.creative ? 'On' : 'Off'}`, icon: state.creative ? 'creativeOn' : 'creativeOff', toggle: true },
      { id: 'rain', label: `Rain: ${state.rain ? 'On' : 'Off'}`, icon: state.rain ? 'rainOn' : 'rainOff', toggle: true },
      { id: 'debug', label: `Debug: ${state.debugMode ? 'On' : 'Off'}`, icon: 'debug', toggle: true },
  ];
}

/** Options → File: a new world, or loading / saving one (their own screens; Back returns here). */
function fileItems(state) {
  return [
    newItem(state),
    { id: 'load', label: 'Load', icon: 'load', submenu: true },
    { id: 'save', label: 'Save', icon: 'save', submenu: true },
  ];
}

/**
 * Returns { title, items: [{ id, label, icon, sub?, disabled?, accent?, slider?, submenu?, toggle?, dropdown?, section? }] } for the current
 * menu screen. `submenu`: the button opens another menu screen (drawn with a right arrow at its far right).
 * `dropdown`: { open, options: [{ id, label, icon, selected }] }: the button opens or closes a list of
 * choices beneath it (drawn with a chevron at its far right).
 * `section`: { open, items, table? }: like a dropdown, but what opens beneath the button is more menu
 * entries (indented), and `table` that control schema (id), `input` the input in use: its Controls guide, that input drawn and labelled (threejs-ui's controlsGuide.js).
 * `toggle`: the button switches a setting (On / Off, or the next choice); Right on the keyboard presses it too.
 * Every submenu lists Back first; renderers draw it at the very top of the panel
 * (above the save-name row). The Options screen itself has none: its gear button closes it.
 */
export function menuModel(state) {
  const { menu, saves, savesError, page } = state;
  if (menu === 'main') {
    // File, Controls, Display, Accessibility and Other open in place, beneath their buttons (one at a time)
    const schema = CONTROL_SCHEMAS[state.controlSchema] ?? CONTROL_SCHEMAS.observer;
    return {
      title: GAME_TITLE,
      items: [
        { id: 'file', label: 'File', icon: 'file', section: { open: state.section === 'file', items: fileItems(state) } },
        { id: 'controls', label: 'Controls', icon: 'controls', section: { open: state.section === 'controls', table: schema.id, input: state.inputDevice, items: controlsItems(state) } },
        { id: 'display', label: 'Display', icon: 'display', section: { open: state.section === 'display', items: displayItems(state) } },
        { id: 'accessibility', label: 'Accessibility', icon: 'accessibility', section: { open: state.section === 'accessibility', items: accessibilityItems(state) } },
        { id: 'other', label: 'Other', icon: 'other', section: { open: state.section === 'other', items: otherItems(state) } },
        // (read-only: its rows in a well, wrapped; its link opens windowed only)
        { id: 'about', label: 'About', icon: 'about', section: { open: state.section === 'about', rows: aboutRows(GAME_TITLE), wrap: true, links: state.inXR ? undefined : ABOUT_LINKS, items: [] } },
      ],
    };
  }

  const items = [BACK];
  if (menu === 'save') items.push({ id: 'savenew', label: 'New save file', icon: 'savenew', accent: true });

  if (savesError) {
    items.push({ id: 'noop', label: 'Saves folder unavailable', sub: savesError, icon: 'info', disabled: true });
  } else if (!saves) {
    items.push({ id: 'noop', label: 'Loading…', icon: 'info', disabled: true });
  } else if (!saves.length) {
    items.push({ id: 'noop', label: menu === 'load' ? 'No save files yet' : 'No existing files', icon: 'info', disabled: true });
  } else {
    const pages = Math.max(1, Math.ceil(saves.length / PAGE_SIZE));
    const p = Math.min(page, pages - 1);
    for (const f of saves.slice(p * PAGE_SIZE, p * PAGE_SIZE + PAGE_SIZE)) {
      items.push({
        id: `${menu}:${f.name}`,
        label: displayName(f.name),
        sub: formatDate(f.modified),
        icon: menu === 'save' ? 'save' : 'file',
      });
    }
    if (pages > 1) {
      items.push({ id: 'prev', label: `Previous  (${p + 1}/${pages})`, icon: 'prev', disabled: p === 0 });
      items.push({ id: 'next', label: 'Next', icon: 'next', disabled: p >= pages - 1 });
    }
  }
  return { title: menu === 'save' ? 'Save' : 'Load', items };
}
