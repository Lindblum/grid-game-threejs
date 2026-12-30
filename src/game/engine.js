import { LINK_PREFIX, openLink } from './about.js';
import * as THREE from 'three';
import { TrackballControls } from 'three/addons/controls/TrackballControls.js';
import { CameraCollider } from './cameraCollision.js';
import { InventoryView } from './inventoryView.js';
import { HeldBodies } from './heldBodies.js';
import { ControllerGuide } from './controllerGuide.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { STEP_FRACTION, World, arcPoint, excretedType, isSaveData, parseTemplate } from './world.js';
import { createPadPicker } from './activePad.js';
import { AUTO, choosePad, chosenPads, padChoices } from '../gamepads.js';
import { treeQuench, stepFlight, canStand, pathToward, mateChoices, startMate, stepEggs, stepSquirmies, stepSight, stepNimbus, stepSoloCreatures, stepDirt, stepGroups, stepRain, stepWater, stepMush, stepSink, stepFog, stepNimbusDrift, stepWood, creatureEat, creatureEatNearby, edibleNeighbors, excretableCells, nextSteppedCell, steppableCells } from './sim.js';
import { BLOCK, BLOCK_COLORS, TOOL, TOOLS, isCreature } from './tools.js';
import { debugSections } from './debugSections.js';
import { GRAPH_VIEW, PopulationHistory, loadGraphView, saveGraphView } from './popGraph.js';
import { EVENT_REACTIONS, fillTemplate } from './events.js';
import { MAX_BREATH, MAX_QUENCH, MAX_SATE, canBreathe, needsOf, needsOfType, stepNeeds } from './needs.js';
import { PainPulses } from './painPulses.js';
import { HealthBars } from './healthBars.js';
import { CreatureOutlines } from './outlines.js';
import { BEHAVIOR, BUFF_TYPES, blockProps, canEat, canFly, canWalkOn, describeBuff, isSingleCreature, isChainCreature, isTranslucent } from './blocks.js';
import { SELECT_GREEN } from './icons.js';
import { GRID, NEIGHBOR_DIRS, cellKey, cmDist2, faceFromNormal, fromCm, gridMode, isValidCell, onGridChange, toCm } from './lattice.js';
import { GRIDS } from './grids.js';
import { EDGE_SHADE, MATERIALS, cellFaces, createBlockGeometry } from './geometry.js';
import { createTouchBallMaterial, touchBallTime } from './touchBall.js';
import {
  playPlace, playDelete, playTick, playResume, playPause, playLoad, playSave, playError, unlockAudio, setSoundVolume,
  playReady, playGo, playSfx, playWait, playAssign, playCreatureDone, playCreatureDeath,
  setListener, beginTurnSounds, endTurnSounds, cancelTurnSounds, setMusicLevel, MUSIC_LEVEL,
} from './audio.js';
import { RightHudPanel, MenuPanel, SidePanel, ViewPanel } from './xrPanels.js';
import { debugModel } from './debugModel.js';
import { HeaderPlaque, lastWasTouch } from './headerLabel.js';
import { PERFORMANCE_TOGGLE, getPerf, perfFrameEnd, perfFrameStart, performancePanel, setPerf, watchPerf } from './perf.js';
import { stepCell } from './stepCell.js';
import { THEMES, applyTheme, getTheme, subscribeTheme } from './theme.js';
import { menuModel, focusCells, MENU_TOGGLE, displayName, SCREEN_STEREO_VIEWS, PAGE_SIZE, SPEED, BRIGHTNESS, TEXT_SIZE, XR_RESOLUTION, VOLUME, CAMERA_SPEED, GYRO_SENSITIVITY, VIBRATION, STEREO_DEPTH, STEREO_CONVERGENCE, BACKGROUNDS, XR_VIEWS, availableViews, parsePick, isDisabledChoice, cameraChoices, focusables, pageFocusables, sectionOf } from './menu.js';
import { GazeDwell, GazeReticle, IDLE_DISTANCE } from './gaze.js';
import { PhoneStereo, PHONE_AR_SESSION_INIT } from './phoneStereo.js';
import { CardboardRig, CameraFeed, enterCardboard, exitCardboard, isHeadsetBrowser, isPhone } from './cardboard.js';
import { loadOptionsCookie, saveOptionsCookie } from './optionsCookie.js';
import { ALLOW_CAMERAS, CAMERA_DEFAULTS, CAMERA_SLIDERS, CAMERA_TOGGLES } from '../eye/options.js';
import { HeadTracker } from '../eye/head.js';
import { turnCamera } from '../eye/turnCamera.js';
import { gyroName, gyroSupported, requestGyro, restoreGyro, subscribeGyro, takeGyro } from './gyro.js';
import { listSaves, readSave, writeSave, normalizeSaveName, timestampName } from './saves.js';

/** Paused, frames keep being drawn for this many after anything changes (Engine.wake), then stop until the next change. */
const WAKE_FRAMES = 30;
const CM = 0.01; // world units are metres; lattice units are cm

const COUNTDOWN_SECONDS = 3; // the page, New and Load all start with a T -3 … 0 countdown before play
/** A turn's phases run until this much time (ms) has gone in a frame; the rest go on next frame (_continueTurn). */
const TURN_SLICE_MS = 6;
const XR_RAY_LENGTH = 1.0; // 1 m
/** XR grab: a dropped creature slides from the hand into its cells over this long (s). */
const DROP_SLIDE_S = 0.15;
/** XR grab: how far (lattice units) from where it's let go a dropped creature looks for cells it fits; then round where it was taken from, further. */
const DROP_SEARCH = 6;
const DROP_SEARCH_HOME = 24;
/** XR: each controller's touch ball (a grid cell, touchBall.js), what a grip takes hold of blocks and creatures by: how far in front of the controller its near side is (m, along the ray). */
const TOUCH_BALL_GAP = 0.03;
/** XR grab haptics, [strength, ms]: picking a creature up, letting it go, and the hum while carrying it (a pulse every CARRY_HUM_EVERY s, so they run together). */
const CARRY_PULSE = { take: [0.6, 50], drop: [0.5, 40], hum: [0.12, 60] };
const CARRY_HUM_EVERY = 0.05;
/** XR: the two touch balls touching each other, [strength, ms]: a bump as they meet, then a buzz (every CARRY_HUM_EVERY s) while they touch; both controllers. */
const BALL_TOUCH_PULSE = { meet: [0.8, 40], buzz: [0.35, 60] };
const _ballQuat = new THREE.Quaternion();
const SELECT_TOOL = TOOLS.find((t) => t.id === TOOL.SELECT); // (the tool in use when none can be picked: _activeTool)

/**
 * Options → Display → XR Resolution turned down during an XR session (whose framebuffer size is
 * fixed when it starts): each eye is drawn into this share of its part of the framebuffer
 * (XRView.requestViewportScale, asked on every view three.js gets from the frame), from the
 * next frame on. 1: all of it.
 */
let xrViewportScale = 1;
if (typeof XRFrame !== 'undefined' && XRFrame.prototype.getViewerPose) {
  const getViewerPose = XRFrame.prototype.getViewerPose;
  XRFrame.prototype.getViewerPose = function (space) {
    const pose = getViewerPose.call(this, space);
    if (pose && xrViewportScale < 1) for (const view of pose.views) view.requestViewportScale?.(xrViewportScale);
    return pose;
  };
}
const GAZE_RAY_LENGTH = 2.0; // hands-free XR: how far the gaze reaches (tools and UI)
const SBS_EYE_SEPARATION = 0.064; // View Mode → 3D: SBS, m
// hands-free XR: the HUDs (and the menu above them) float this far ahead, this far below the eyes,
// and swing round to the front once the head has turned GAZE_DOCK_TURN away from them
const GAZE_DOCK_DISTANCE = 0.55;
const GAZE_DOCK_DROP = 0.2;
const GAZE_DOCK_TURN = THREE.MathUtils.degToRad(40);
const GAZE_DOCK_MOVE = 0.3; // m: …or once the head has moved this far
// a phone's XR view is smaller (and in a viewer blurrier) than a headset's: a bigger menu stays readable
const PHONE_MENU_SCALE = 1.5;
const _sbsSize = new THREE.Vector2();
const DESKTOP_RAY_LENGTH = 50;
const WHEEL_TOOL_REARM_MS = 200; // horizontal-scroll tool switching: quiet gap that ends one push
const BG = new THREE.Color('#1b2029');
// Creature controls (R3): the creature's view, the Observer camera orbiting the creature's head. It starts
// two cells (4 cm) away, above and behind it at 45° (cm, the camera's own frame: y = up,
// z = back), and may zoom in to POV_MIN_DISTANCE_M (m; just clear of the head)
const POV_BOOM = new THREE.Vector3(0, 1, 1).setLength(4);
const ZOOM_OUT_S = 0.8; // back to Observer: the camera moves out to its old distance over this long
const ROTATE_SPEED = 5; // the trackball's mouse orbiting, about as fast as the old orbit controls
const POV_MIN_DISTANCE_M = 0.018;
const _povQ = new THREE.Quaternion();
const _povLook = new THREE.Vector3();
const _povTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // the camera looks down -z, a creature faces +z
// scratch for the listener (positional sound)
const _earPos = new THREE.Vector3(), _earFwd = new THREE.Vector3(), _earUp = new THREE.Vector3();
const _earQuat = new THREE.Quaternion(), _earScale = new THREE.Vector3();
/** Options → Background: Skybox: a 2:1 panorama wrapped all around the scene (loaded on first use). */
const SKYBOX_URL = `${import.meta.env.BASE_URL}img/space.jpg`; // (public/img/)
const ORBIT_HEIGHT_CM = 100; // light 1 m above the scene
const ORBIT_RADIUS_CM = 300; // 3 m radius
const ORBIT_PERIOD_S = 60; // one revolution per minute
const GRAB_MIN_SCALE = 0.1; // two-hand zoom limits, relative to life size (1 lattice cm = 1 cm)
const GRAB_MAX_SCALE = 20;
const XR_POV_ZOOM = 4; // XR: taking a creature's view zooms the build in this much about its head (_xrPovZoom)
const FLY_M_PER_WHEEL_PX = 0.00005; // zoomed all the way in, scrolling flies forward: ~0.5 cm per wheel notch
const FLY_M_PER_PAD_S = 0.08; // …and the gamepad's RT flies up to 8 cm/s
// The windowed camera settles, gently, so down (toward the origin: gravity) is down (see _settleCamera):
// its roll eases level, and it drifts round its orbit to look down on its target from between these
// heights (degrees above the target's ground). Each eases over about _S seconds, never faster than _MAX_DEG_S.
const ROLL_LEVEL_S = 3;
const ROLL_LEVEL_MAX_DEG_S = 20;
const SETTLE_ELEVATION_DEG = [15, 70];
const SETTLE_S = 4;
const SETTLE_MAX_DEG_S = 10;
const _setOrigin = new THREE.Vector3(), _setGround = new THREE.Vector3(), _setOff = new THREE.Vector3();
const _setAxis = new THREE.Vector3(), _setFwd = new THREE.Vector3(), _setWant = new THREE.Vector3(), _setCur = new THREE.Vector3();
/** Creature controls: the next-step dot's radius (cm; a cell's inradius is 1 cm), small enough not to hide the cell. */
const STEP_MARKER_RADIUS_CM = 0.05;
/** Creature controls: the lines to the cells a creature could step into, room for this many at once (all controlled creatures). */
const STEP_LINES_MAX = 512;
/** Direction Guides: an edge step's arc round its edge (World.edgeVia) is drawn as this many straight pieces. */
const EDGE_ARC_SEGMENTS = 8;
// Select tool: the destination being pointed at is a dot (cm), with a dotted line to it from each
// selected creature's head (dash and gap, cm)
const TARGET_DOT_RADIUS_CM = 0.08;
const TARGET_LINE_DOT_CM = 0.06;
const TARGET_LINE_GAP_CM = 0.1;
const TARGET_LINES_MAX = 512; // (segments: each selected creature's path to the target, round edges in arcs)
/** Creature controls: the stick picks the step line nearest its direction on screen, within this (cosine: ~70°). */
/** The camera this close to a block's surface (cm), or inside it, draws it see-through: the near plane (0.25 cm, ~0.4 cm at its corners) would cut it. */
const SEE_THROUGH_REACH_CM = 0.45;
/** How far (px) the pointer may move between a left press and its release for it to be a click (the tool) rather than a drag (the camera). */
const CLICK_MAX_MOVE_PX = 6;
/** Delete tool: held this long (ms; mouse button, XR trigger, gamepad A), it takes the whole cluster (_updateDeleteHold). */
const DELETE_HOLD_MS = 450;
const STEER_SCREEN_COS = 0.35;
/**
 * XR panels (Options, Performance, Debug, the Edit panel; see _layoutPanels): docked on a controller, they
 * stand side by side in its pointing frame (-Z forward, +Y up), their bottoms on
 * the dock's anchor (DOCK_ANCHOR), the first one's toggle button over the controller, tilted so their faces
 * tip up toward the eyes (as in xr-music-threejs).
 */
const XR_PANEL_ORDER = ['options', 'performance', 'debug', 'view', 'right'];
/** Docked on one controller, the panels stand stacked, top to bottom in this order (the last nearest the controller). */
const XR_DOCK_STACK = ['options', 'right', 'performance', 'debug', 'view'];
/** Where the stack stands on the left controller, in its pointing frame (threejs-ui's XR.md; mirrored on the right: X, yaw and roll negated): its anchor (m)… */
const DOCK_ANCHOR = Object.freeze({ x: -0.01, y: 0.06, z: 0.02 });
/** …and its turn (rad, YXZ): the top leaning forward, then rolled a little. */
const DOCK_TURN = Object.freeze({ tilt: THREE.MathUtils.degToRad(-45), yaw: 0, roll: THREE.MathUtils.degToRad(5) });
const PANEL_DOCK_GAP = 0.008; // m between docked panels
const PANEL_DOCK_REACH = 0.12; // m: a held panel let go this near the other controller docks there
const PANEL_TOUCH_REACH = 0.03; // m: a grip this near a panel's face takes it
const PANEL_GROW_RATE = 12; // per second: a panel in the hand eases to its free size
const GRIP_TAP_S = 0.3; // a grip pressed no longer than this is a tap…
const GRIP_DOUBLE_TAP_S = 0.35; // …and pressed again within this, a double tap (once more: a triple tap)
const PANEL_FLY_S = 0.4;
/** XR: a grip's thumbstick up / down pushes what it holds (panel, creature, the build) away along its ray / reels it in: per second at full tilt, this share of its distance from the hand… */
const PUSH_RATE = 1.5;
const PUSH_MIN_M = 0.25; // …but never slower than at this distance (m)
const PANEL_REEL_MIN_M = 0.05; // a panel reels in no nearer the hand than this (m)
const ROLL_RATE = Math.PI;
/** XR: a probe (touch ball) on a panel's face presses it, like a fingertip: within this of the face (m, beyond its own size) it points there… */
const POKE_REACH_M = 0.015;
const POKE_PRESS = 0.55; // …pushed in until its centre is this share of its size from the face, it presses…
const POKE_RELEASE = 0.85; // …and pulled back past this, lets go
const _pokeScale = new THREE.Vector3(); // XR: a grip's thumbstick left / right turns the build about that controller's ray, at most this fast (rad/s) // a triple tap's panels fly to their dock over this long
const MENU_SCROLL_PX_S = 1400; // XR Options: canvas px a second it scrolls at the thumbstick's full tilt
const PANEL_PULSE = { grab: [0.6, 50], detach: [0.4, 30], dock: [0.9, 80], zone: [0.25, 20] }; // haptics: [strength, ms]
const _panelRay = new THREE.Raycaster();
const _panelOffset = new THREE.Matrix4();
const _panelStep = new THREE.Matrix4();
const _panelWorld = new THREE.Matrix4();
const _dockAnchor = new THREE.Vector3();
const _dockTurn = new THREE.Quaternion();
const _dockEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const GRID_MODE_KEY = 'gridMode'; // localStorage: the grid mode of the last world, for the next page load
/** Keyboard creature controls: each direction key as a left stick push ([right, down], like the gamepad's axes). */
const KEY_STICK = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
/** XR: two right-trigger presses this close together (ms) on a creature are a double press (like a double-click). */
const XR_DOUBLE_PRESS_MS = 400;
const START_CAMERA = new THREE.Vector3(0.22, 0.26, 0.4).normalize().multiplyScalar(0.5); // 50 cm from origin

/** Thick wireframe of a block (the grid mode's cell) made from thin cylinders (visible in XR too). */
function makeWireframe(color, radiusCm) {
  const group = new THREE.Group();
  group.userData.material = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  group.userData.radius = radiusCm;
  buildWireframe(group);
  group.visible = false;
  return group;
}

/** (Re)builds wireframe `group`'s tubes and corner balls around the active grid's cell. */
function buildWireframe(group) {
  for (const c of [...group.children]) {
    group.remove(c);
    c.geometry.dispose();
  }
  const { material: mat, radius: radiusCm } = group.userData;
  const seen = new Set();
  const up = new THREE.Vector3(0, 1, 0);
  const cyl = new THREE.CylinderGeometry(radiusCm, radiusCm, 1, 6, 1, true);
  const ball = new THREE.SphereGeometry(radiusCm, 8, 6);
  const verts = new Map();
  for (const f of cellFaces()) {
    for (let i = 0; i < f.verts.length; i++) {
      const a = f.verts[i], b = f.verts[(i + 1) % f.verts.length];
      const ka = a.toArray().join(','), kb = b.toArray().join(',');
      verts.set(ka, a);
      const k = [ka, kb].sort().join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      const m = new THREE.Mesh(cyl, mat);
      const d = b.clone().sub(a);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.scale.set(1, d.length(), 1);
      m.quaternion.setFromUnitVectors(up, d.normalize());
      group.add(m);
    }
  }
  for (const v of verts.values()) {
    const s = new THREE.Mesh(ball, mat);
    s.position.copy(v);
    group.add(s);
  }
}

/** The Edit panel's own button (the pencil), as one of its controls (state.menuFocus). */
export const EDIT_TOGGLE = 'edit';

export class Engine {
  constructor(container) {
    this.container = container;
    this.listeners = new Set();
    this.state = {
      screen: 'playing',
      paused: true, // the game opens on Options (its gear lit, threejs-ui) over a New scene, whose countdown starts as it's closed
      menu: 'main', // 'main' (Options) | 'load' | 'save' (Options → File)
      gridMode: gridMode(), // the world's grid mode (grids.js): chosen from New's dropdown, or by the save loaded
      soundVolume: VOLUME.default, // Options → Accessibility → Volume: 0 (off) to 1
      controlSchema: 'observer', // 'observer' (default) or 'creature' (R3 with a creature selected; the camera takes on its view): controls.js
      musicVolume: VOLUME.default, // Options → Accessibility → Music: 0 (off) to 1; plays while the game is running (quieter in the pause menu)
      gameTime: -COUNTDOWN_SECONDS, // whole seconds (turns) since New / Load; negative = countdown
      background: 'passthrough', // Options → Background: 'solid', 'skybox' or 'passthrough' (XR passthrough; solid elsewhere)
      materials: 'procedural', // Options → Materials: 'solid', 'simple' or 'procedural' shaders (geometry.js MATERIALS)
      ambientOcclusion: true, // Options → Ambient Occlusion: darker corners between blocks
      speed: SPEED.default, // Options → Speed: 0x–4x (0x: stopped), where 1x is 60 turns a minute (sets the turn and animation length)
      rain: true, // Options → Other → Rain: random raindrops appear 1 m out every 10th turn
      creative: true, // Options → Other → Creative: the tools (blocks, Delete) can be picked; off, only Select (toolsAvailable)
      showHealth: false, // Options → Display → Show Health: HP, Sate and Quench bars above every critter (healthBars.js)
      fog: true, // Options → Fog: Fog blocks are drawn (off: hidden, and the pointer passes through them)
      debugMode: false, // Options → Other → Debug: debug panel (HUD / XR tablet)
      performanceOpen: false, // the Performance panel (perf.js), open or just its button; closed each time the page starts
      brightness: BRIGHTNESS.default, // Options → Display → Brightness: a multiplier on the scene's lights (setBrightness)
      xrResolution: XR_RESOLUTION.default, // Options → Display → XR Resolution: the headset's framebuffer scale (setXRResolution)
      xrResolutionActive: null, // the XR session's own (fixed when it starts), while in one
      vsync: true, // Options → Display → VSync: frames paced by the display (off: as fast as they can be drawn; see _applyVSync)
      antialias: true, // Options → Display → Anti-aliasing (the renderer's MSAA: only takes effect when the page loads; see _initRenderer)
      refraction: true, // Options → Refraction: Crystal and Water bend what's behind them, with Procedural materials (Off, or Simple / Solid: just see-through, cheaper)
      smoothRendering: false, // Options → Rendering: Smooth (clusters drawn as merged, smoothed bodies) or Blocky (default)
      cameraSpeed: CAMERA_SPEED.default, // Options → Accessibility → Camera Speed: a multiplier on the camera's turning
      gamepad: AUTO, // Options → Controls → Gamepad: the one last used, or one chosen (gamepads.js)
      gamepads: [], // ...those connected (App.jsx's useGamepads)
      gyroTurning: false, // Options → Controls → Gyro Turning: a gamepad's gyro turns the camera too, beside the right stick (_gyroCamera)
      gyroSensitivity: GYRO_SENSITIVITY.default, // Options → Controls → Gyro Sensitivity: × how far it turns for a turn of the pad
      gyro: { supported: gyroSupported(), name: gyroName(), status: null }, // the pad whose gyro is read (gyro.js): WebHID there, its name once found, Gyro Controller's result
      ...CAMERA_DEFAULTS, // Options → Controls: Camera, Head Tracking, Head Turning and the Camera Tracking panel's (eye/options.js)
      cameras: [], // ...the webcams there are, and what went wrong asking for them (setTracking)
      cameraError: null,
      tracksHead: false, // ...Head Tracking and Head Turning at work: on, with a camera chosen, outside XR
      turnsHead: false,
      cameraPanel: false, // ...its panel's open (the game paused, Options closed)
      stereoDepth: STEREO_DEPTH.default, // Options → Display (3D views): × the eyes' separation (_stereoEyeSep)
      stereoConvergence: STEREO_CONVERGENCE.default, // Options → Display (3D views): the screen's distance, m (_setStereoFocus)
      vibration: VIBRATION.default, // Options → Accessibility → Vibration: the controllers' haptics, 0 (off) to 2 (_pulse; 1 as made)
      theme: null, // Options → Display → Theme: the menus' colours, as chosen (null: the system's light or dark)
      themeShown: getTheme(), // ...and the one shown (theme.js)
      textSize: TEXT_SIZE.default, // Options → Accessibility → Text Size: the page UI's text, a multiplier
      textSizeDragged: null, // ...while its slider's dragged: only its label shows it, till it's let go (dragTextSize)
      graphView: loadGraphView(), // Debug → Graphs: its zoom (popGraph.js GRAPH_VIEW)
      controllerGuide: false, // Options → Accessibility → XR Control Guides: XR labels beside the controllers' buttons (_guideTexts)
      directionGuides: true, // Options → Accessibility → Direction Guides (or G): Creature controls' step lines and dots, and aimed Eat / Excrete's
      viewInternal: false, // Options → Accessibility → View Internal: the selected / controlled creatures see-through, their inventories inside
      observerCameraInvert: false, // Options → Accessibility → Observer Camera: Invert turns orbiting the other way
      controlCameraInvert: true, // Options → Accessibility → Control Camera: the same, under Creature controls
      saves: null,
      savesError: null,
      page: 0,
      toolIndex: 0,
      inXR: false, // in an XR view (a WebXR session, or the handheld motion-sensor view)
      screenView: 'normal', // View Mode outside XR: 'normal', 'sbs' or 'sbsFull' (see menu.js currentView)
      windowView: 'normal', // the last of those picked (remembered: a refresh comes back to it; screenView goes Normal on entering XR)
      views: ['normal'], // View Mode: the views this device can show (menu.js availableViews)
      phone: false, // a phone / tablet: XR is Phone AR or Phone Viewer instead of HMD Stereo
      phoneStereo: true, // phone XR: two lens-corrected eyes for a viewer (Phone Viewer), else one view (Phone AR)
      handheld: false, // the motion-sensor XR view is showing (phones without WebXR AR)
      xrSupport: null, // truthy when this browser can start XR at all
      xrAR: false, // browser supports immersive-ar (passthrough), e.g. Quest Browser
      domOverlay: false, // the XR session shows the page's UI over the view (XR: Phone AR, see screenUI)
      xrVR: false, // browser supports immersive-vr, e.g. PC Chrome with a headset over Link
      blockCount: 0,
      rightHudOpen: true, // the Edit panel (its pencil button): shown, or only the button
      editing: false, // windowed: the Edit panel has the controls' focus, the game paused (paused, with this off: Options is open)
      toolsOpen: true, // its Block dropdown: open (the tools show) or closed
      // what the selected creatures could do right now (the Edit panel's actions; _updateActions):
      // eat (the distinct block types next to them they could eat), excrete (the block type that
      // would come out, with somewhere for it to go); input: which glyphs to show ('mk', 'pad', 'xr')
      actions: { eat: [], excrete: null, mate: [] },
      inputDevice: 'mk',
      touchInput: false, // ...'mk' being a finger on a touch screen (the Header Label's icon)
      toast: null,
      menuError: null, // what last went wrong, at the foot of the Performance panel (see toast)
      cameraTrouble: null, // the webcam's, likewise (App.jsx)
      gamepadAim: false, // aiming with a gamepad (crosshair at screen centre)
      menuFocus: MENU_TOGGLE, // id of the menu item focused with the keys or the gamepad (the gear, as the page starts)
      dropdown: null, // the menu dropdown whose list is open ('new' | 'view' | 'background'), see menu.js
      section: null, // the Options section open beneath its button ('file' | 'controls' | 'display' | 'accessibility' | 'other' | 'about'), see menu.js
      selectPhase: 'select', // Select tool: 'select' (pick a creature) or 'target' (pick where it walks)
    };
    this._toastId = 0;
    this.turnSeconds = 60 / (SPEED.turnsPerMinute * SPEED.default);
    this.mouse = null;
    this.target = null;
    this.hands = { left: null, right: null };
    this._stickArmed = true;
    this._leftMenuWas = false;
    this._menuHover = null;
    this._hudHover = null;
    this._xrFrames = 0;
    this._grab = null;
    this.selected = []; // Select tool: the selected creatures (currently at most one)
    this._pulses = []; // copies of the Select target dot (and Direction Guides' dots) spreading out and fading, one per turn

    this._headset = isHeadsetBrowser();
    const phone = isPhone();
    this.state.phone = phone;
    this.state.views = availableViews({ phone, headset: this._headset, xrSupported: false });

    this._initRenderer();
    this._initScene();
    this._initXR();
    setPerf({ renderer: this.renderer });
    this._bindEvents();
    this._detectXR();
    subscribeTheme(() => this.setState({ themeShown: getTheme() }));
    this._applyOptions(loadOptionsCookie()); // Options saved last time (cookie), if any
    // Controls → Gyro Turning: the pad picked before is found again by itself (Gyro Controller picks one)
    subscribeGyro(() => this.setState({ gyro: { ...this.state.gyro, name: gyroName() } }));
    restoreGyro().catch(() => {});

    // the grid mode used last time (kept by the onGridChange listener in _initScene), if any
    let lastGrid = null;
    try { lastGrid = localStorage.getItem(GRID_MODE_KEY); } catch { /* (no storage) */ }
    if (GRIDS[lastGrid] && lastGrid !== gridMode()) this.world.setGridMode(lastGrid);
    this.world.generateNew();
    this._syncCount();
    this._clock = 0;
    playReady(); // T -3 (silent until the page has had a click or key press: browser audio policy)
    // (an XR session always runs on the headset's own frame loop)
    this.renderer.xr.addEventListener('sessionstart', () => this._applyVSync());
    this.renderer.xr.addEventListener('sessionend', () => this._applyVSync());
    this._applyVSync();
  }

  /**
   * Options → Display → VSync. On: a frame per display refresh (requestAnimationFrame, through
   * three's animation loop). Off: the next frame starts as soon as one is done (a message
   * loop), so the frame rate isn't capped at the refresh rate; the browser still shows them
   * at its own refreshes. An XR session, or a hidden page, always waits for its frames.
   */
  _applyVSync() {
    setPerf({ vsync: this.state.vsync });
    const free = !this.state.vsync && !this.renderer.xr.isPresenting;
    if (this._loopFree === free) return;
    this._loopFree = free;
    if (!free) {
      this._freeLoop = null;
      this.renderer.setAnimationLoop(this._tick);
      return;
    }
    this.renderer.setAnimationLoop(null);
    const loop = (this._freeLoop = new MessageChannel());
    loop.port1.onmessage = () => {
      if (this._freeLoop !== loop) return;
      if (document.hidden || this._idle) return void requestAnimationFrame(() => { this._tick(performance.now()); loop.port2.postMessage(0); }); // (rests while hidden, or paused with nothing to draw: _tick)
      this._tick(performance.now());
      loop.port2.postMessage(0);
    };
    loop.port2.postMessage(0);
  }

  // ---------------------------------------------------------------- state
  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = () => this.state;
  setState(patch) {
    const wasOpen = this.state.paused;
    this.state = { ...this.state, ...patch };
    this.wake(); // (a setting may change the picture)
    if (wasOpen && !this.state.paused) this._saveOptions(); // closed Options (gear, Esc, …)
    // the music plays while the game is running, at half its volume in the pause menu (fades in /
    // out as the game starts / stops; pausing and unpausing switch it at once)
    const s = this.state;
    setMusicLevel(
      s.screen === 'playing' ? s.musicVolume * (s.paused ? MUSIC_LEVEL.paused : MUSIC_LEVEL.playing) : 0,
      wasOpen !== s.paused,
    );
    for (const fn of this.listeners) fn();
  }

  /** The settings the Options menu controls, as saved to the options cookie. */
  static OPTION_KEYS = ['theme', 'musicVolume', 'soundVolume', 'background', 'materials', 'ambientOcclusion', 'speed', 'rain', 'creative', 'fog', 'showHealth', 'debugMode', 'smoothRendering', 'refraction', 'antialias', 'vsync', 'xrResolution', 'brightness', 'windowView', 'textSize', 'cameraSpeed', 'vibration', 'stereoDepth', 'stereoConvergence', 'controllerGuide', 'directionGuides', 'viewInternal', 'rightHudOpen', 'toolsOpen', 'observerCameraInvert', 'controlCameraInvert', 'gamepad', 'gyroTurning', 'gyroSensitivity', ...Object.keys(CAMERA_DEFAULTS)];

  /** Options → Accessibility → Direction Guides, or G while playing: on / off; remembered. */
  toggleDirectionGuides() {
    const on = !this.state.directionGuides;
    this.setState({ directionGuides: on });
    if (!this.state.paused) {
      this.toast(`Direction Guides ${on ? 'on' : 'off'}`);
      this._saveOptions(); // (the menu saves on leaving Options; the key saves at once)
    }
  }

  /** Options → Other → Debug, or ` / ~ while playing: the Debug panel (XR: the debug tablet) on / off; remembered. */
  toggleDebug() {
    const on = !this.state.debugMode;
    this.setState({ debugMode: on });
    this._saveOptions(); // (the menu saves on leaving Options; the key saves at once)
    console.info(`Debug mode ${on ? 'on' : 'off'}`);
  }

  /** The Performance panel's button: opens or closes it, all else (a pause, an open menu) left as it is. */
  togglePerformance() {
    playTick();
    this.setState({ performanceOpen: !this.state.performanceOpen });
    watchPerf(this.state.performanceOpen);
  }

  /** The Performance panel's model (perf.js's, and the game's own rows), made afresh only as new figures come. */
  performanceModel() {
    const perf = getPerf(), open = this.state.performanceOpen, was = this._perfModel;
    if (was?.stats === perf.stats && was.model.open === open) return was.model;
    const ms = (v, digits) => (v == null ? '–' : `${v.toFixed(digits)} ms`);
    const animMs = perf.stats && this._animFrames ? this._animTotal / this._animFrames : null; // (over the figures' own second)
    this._animTotal = this._animFrames = 0;
    const rows = [
      ['Turn', ms(this.turnMs, 1), { title: "Working out the last turn's actions (spread over several frames)" }],
      ['Animation', ms(animMs, 2), { title: 'Moving and animating the blocks each frame' }],
    ];
    const model = performancePanel({ open, perf, rows });
    this._perfModel = { stats: perf.stats, model };
    return model;
  }

  _saveOptions() {
    saveOptionsCookie(Object.fromEntries(Engine.OPTION_KEYS.map((k) => [k, this.state[k]])));
  }

  /**
   * Applies saved Options settings (from the cookie): each one sets the state and does what
   * its menu item does (mutes audio, recompiles materials, sets shader uniforms, …). Unknown
   * or wrongly-typed values are ignored, so an old or damaged cookie can't break anything.
   */
  _applyOptions(saved) {
    if (!saved) return;
    if (['normal', ...SCREEN_STEREO_VIEWS].includes(saved.windowView)) this.setState({ screenView: saved.windowView, windowView: saved.windowView }); // View Mode, the last outside XR
    const bool = (k) => typeof saved[k] === 'boolean';
    // (older settings stored Music and Sounds on / off)
    if (typeof saved.musicVolume === 'number' || bool('musicOn')) this.setMusicVolume(saved.musicVolume ?? (saved.musicOn ? 1 : 0));
    if (typeof saved.soundVolume === 'number' || bool('soundOn')) this.setSoundVolume(saved.soundVolume ?? (saved.soundOn ? 1 : 0));
    if (BACKGROUNDS.includes(saved.background) || bool('passthrough')) {
      // (older settings stored passthrough on / off)
      this.setState({ background: BACKGROUNDS.includes(saved.background) ? saved.background : saved.passthrough ? 'passthrough' : 'solid' });
      this._applyBackground();
    }
    if (MATERIALS.includes(saved.materials) || bool('proceduralMaterials')) {
      // (older settings stored procedural on / off)
      this._setMaterials(MATERIALS.includes(saved.materials) ? saved.materials : saved.proceduralMaterials ? 'procedural' : 'solid');
    }
    if (bool('ambientOcclusion')) {
      this.world.materials.uniforms.uAO.value = saved.ambientOcclusion ? 1 : 0;
      this.setState({ ambientOcclusion: saved.ambientOcclusion });
    }
    if (bool('refraction')) {
      this.world.materials.setRefraction(saved.refraction);
      this.setState({ refraction: saved.refraction });
    }
    // older cookies stored turns per minute (0–240); anything above the max multiplier is one of those
    if (typeof saved.speed === 'number') this.setSpeed(saved.speed > SPEED.max ? saved.speed / SPEED.turnsPerMinute : saved.speed);
    if (typeof saved.movementGuides === 'boolean' && !bool('directionGuides')) this.setState({ directionGuides: saved.movementGuides }); // (its old name)
    for (const k of ['rain', 'creative', 'debugMode', 'smoothRendering', 'antialias', 'vsync', 'controllerGuide', 'directionGuides', 'viewInternal', 'rightHudOpen', 'toolsOpen', 'observerCameraInvert', 'controlCameraInvert', 'gyroTurning']) if (bool(k)) this.setState({ [k]: saved[k] });
    if (THEMES.includes(saved.theme)) this.setTheme(saved.theme);
    if (typeof saved.textSize === 'number') this.setTextSize(saved.textSize);
    if (typeof saved.xrResolution === 'number') this.setXRResolution(saved.xrResolution);
    if (typeof saved.brightness === 'number') this.setBrightness(saved.brightness);
    if (typeof saved.cameraSpeed === 'number') this.setCameraSpeed(saved.cameraSpeed);
    if (typeof saved.gyroSensitivity === 'number') this._setStepped('gyroSensitivity', saved.gyroSensitivity, GYRO_SENSITIVITY);
    if (typeof saved.gamepad === 'string') this.setGamepad(saved.gamepad);
    if (typeof saved.camera === 'string') this.setState({ camera: saved.camera });
    for (const k of CAMERA_TOGGLES) if (bool(k)) this.setState({ [k]: saved[k] });
    for (const [k, spec] of Object.entries(CAMERA_SLIDERS)) if (typeof saved[k] === 'number') this._setStepped(k, saved[k], spec);
    if (typeof saved.vibration === 'number') this.setVibration(saved.vibration);
    if (typeof saved.stereoDepth === 'number') this._setStepped('stereoDepth', saved.stereoDepth, STEREO_DEPTH);
    if (typeof saved.stereoConvergence === 'number') this._setStepped('stereoConvergence', saved.stereoConvergence, STEREO_CONVERGENCE);
    if (bool('smoothRendering')) this.world.setSmoothRendering(saved.smoothRendering);
    if (bool('fog')) this.setFog(saved.fog);
    if (bool('showHealth')) this.setShowHealth(saved.showHealth);
  }
  /** Says `text`: at the top a moment; an error, at the foot of the Performance panel till the next thing's done (in XR both on the view, a moment). */
  toast(text, kind = 'info') {
    if (kind === 'error') {
      playError();
      this.setState({ menuError: text });
    } else this.setState({ toast: { text, id: ++this._toastId }, menuError: null });
    this._hudMessage = { text, until: performance.now() + 2200 };
  }
  /**
   * One line in the console (and so the debug panel's log) for a creature's game event:
   * "[turn 42] consume | Crawly #17 | size 1 | ate Berry". The index is the block's instance
   * index, the size its cluster's (a Squirmy's length). Not for other blocks (Dirt soaking up
   * Water, trees drinking): they happen all the time, and a tree's or the soil's cluster is
   * big to measure.
   */
  /**
   * A world event's reaction from events.json (EVENT_REACTIONS): its sound, pulse and log line.
   * `data`: what the event sent.
   */
  _react(reaction, data) {
    const path = (p) => (p ? p.split('.').reduce((o, k) => o?.[k], data) : data);
    const fill = (text) => fillTemplate(text, path, reaction.words);
    const where = path(reaction.at);
    if (!where) return;
    if (reaction.pulse && !(reaction.pulseBelow != null && !(data.level < reaction.pulseBelow))) this.painPulses.spawn(this.world, where, fill(reaction.pulse), this.world.time);
    const sound = typeof reaction.sound === 'object' ? reaction.sound[path(reaction.sound.by)] : reaction.sound && fill(reaction.sound);
    if (sound) playSfx(sound, reaction.soundGap ?? 90, this._soundAt(where));
    if (reaction.log) {
      const who = path(reaction.log.who ?? reaction.at);
      if (who) this._logEvent(reaction.log.kind, who, fill(reaction.log.text));
    }
  }

  _logEvent(kind, block, detail) {
    if (!isCreature(block.type)) return;
    const inWorld = this.world.get(block.x, block.y, block.z) === block;
    const size = inWorld ? this.world.clusterOf(block).length : 1;
    console.log(` | Turn ${this.world.turn} | ${blockProps(block.type).name} #${block.index} | size ${size} | ${kind} | ${detail}`);
  }

  /** Refreshes the HUD's block total (the Left HUD's Mean Diameter). */
  _syncCount() {
    if (this.state.blockCount !== this.world.size) this.setState({ blockCount: this.world.size });
  }

  // ---------------------------------------------------------------- setup
  _initRenderer() {
    // Options → Display → Anti-aliasing: a WebGL context's multisampling is fixed when it's made, so
    // the saved setting is read here, and a change takes effect on the next page load
    const antialias = loadOptionsCookie()?.antialias !== false;
    this.state.antialiasActive = antialias;
    const r = new THREE.WebGLRenderer({ antialias, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.setClearColor(0x000000, 0);
    r.xr.enabled = true;
    r.domElement.className = 'game-canvas';
    this.container.appendChild(r.domElement);
    this.renderer = r;
  }

  _initScene() {
    const scene = new THREE.Scene();
    scene.background = BG;
    this.scene = scene;

    const cam = new THREE.PerspectiveCamera(60, 1, 0.0025, 20) // near 0.25 cm: inside the camera clearance (cameraCollision.js);
    cam.position.copy(START_CAMERA);
    this.camera = cam;
    scene.add(cam);

    // Trackball: turns freely in every direction, over the poles and on round (the camera's
    // "up" turns with it; the world is a planet, so there's no fixed horizon. Near the ground the
    // camera eases, gently, so down is down: see _settleCamera)
    const controls = new TrackballControls(cam, this.renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }; // left: also tools (a click: see _onPointerUp)
    controls.keys = ['', '', '']; // no A / S / D mode keys (the game uses the keyboard)
    controls.rotateSpeed = ROTATE_SPEED; // (negated each frame while inverted: see _cameraSign)
    controls.zoomSpeed = 1.2;
    controls.panSpeed = 0.3;
    controls.staticMoving = false; // eases out after a drag
    controls.dynamicDampingFactor = 0.15;
    controls.minDistance = 0.04;
    controls.maxDistance = 4;
    controls.update();
    controls.addEventListener('change', () => this.wake()); // (still easing after a drag)
    this.controls = controls;

    const hemi = new THREE.HemisphereLight(0xffff80, 0x404080, 0.25);
    scene.add(hemi);
    const fill = new THREE.DirectionalLight(0xffff80, 1);
    fill.position.set(-1, -0.4, -0.6);
    scene.add(fill);
    this._lights = [[hemi, hemi.intensity], [fill, fill.intensity]]; // (with their intensities as made: Options → Display → Brightness scales them)

    // All lattice content lives in worldRoot (units: cm).
    const root = new THREE.Group();
    root.name = 'worldRoot';
    root.scale.setScalar(CM);
    scene.add(root);
    this.worldRoot = root;
    this.world = new World(root);
    this.painPulses = new PainPulses(root); // (needs.js: hunger / thirst pangs, hurt)
    this.healthBars = new HealthBars(root); // (Options → Display → Show Health)
    this.popHistory = new PopulationHistory(); // Debug → Graphs: block counts, turn by turn (popGraph.js)
    // what the simulation's events look and sound like, and what they log: src/data/events.json
    // (sounds, pulses and log lines, each from where it happens: _react)
    const at = (cell) => this._soundAt(cell);
    for (const [name, reaction] of Object.entries(EVENT_REACTIONS)) this.world.on(name, (data) => this._react(reaction, data));
    // …and what's left in code: housekeeping, and reactions that need more than a table row
    this.world.on('creatureArrived', (creature) => (this._arrivals ??= []).push(creature)); // (its sound once it stops: _soundArrivals)
    this.world.on('blockConsumed', ({ block }) => {
      // a creature eaten whole dies: a one-block creature (a Buzzy's head; not a body segment
      // bitten off), or a chain creature's last segment
      const dies = isSingleCreature(block.type) ? !block.segmentOf
        : isChainCreature(block.type) && (this.world.squirmyOf.get(block)?.segments.length ?? 1) <= 1;
      if (dies) playCreatureDeath(at(block));
    });
    this.world.on('blockVanished', () => this._syncCount());
    this.world.on('creatureDied', () => this._syncCount()); // its block is gone

    // Revolving light: 1 m above the origin, 1 m radius, clockwise seen from above, 1 min per turn.
    // It lives in worldRoot (cm units), so it follows the build when it is moved in XR.
    this.orbitLight = new THREE.PointLight(0xfff4e0, 2.6, 0, 0); // decay 0: no distance falloff
    this._lights.push([this.orbitLight, this.orbitLight.intensity]);
    this._applyBrightness();
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(4.8, 48, 32), // (the sun: golden, its light still the warm white above)
      this.world.materials.sun // (its shader follows Options → Materials: geometry.js createSunMaterial)
    );
    this.orbitLight.add(bulb);
    root.add(this.orbitLight);
    this._updateOrbitLight(0);

    this.placeHL = makeWireframe('#c9ccd1', 0.035);
    this.deleteHL = makeWireframe('#ff2b2b', 0.045);
    this.deleteHL.scale.setScalar(1.05);
    root.add(this.placeHL, this.deleteHL);
    // Select tool: an outline round the selected creatures (yellow) and round one you could select (blue),
    // and the target cell's dot (plus its per-turn spreading copies)
    this.outlines = new CreatureOutlines(this.world, root);
    this._hoverCreature = null;
    this._targetDotGeo = new THREE.SphereGeometry(TARGET_DOT_RADIUS_CM, 16, 12);
    this.targetHL = new THREE.Mesh(this._targetDotGeo, new THREE.MeshBasicMaterial({ color: SELECT_GREEN, toneMapped: false }));
    this.targetHL.renderOrder = 3;
    this.targetHL.visible = false;
    root.add(this.targetHL);
    // …and a dotted line to it from each selected creature's head
    const targetLineGeo = new THREE.BufferGeometry();
    targetLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TARGET_LINES_MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
    targetLineGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TARGET_LINES_MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.targetLine = new THREE.LineSegments(targetLineGeo, new THREE.LineDashedMaterial({
      vertexColors: true, // (each creature's line in its colour, like the Direction Guides)
      dashSize: TARGET_LINE_DOT_CM, gapSize: TARGET_LINE_GAP_CM, transparent: true, opacity: 0.85, depthWrite: false,
    }));
    this.targetLine.frustumCulled = false;
    this.targetLine.renderOrder = 3;
    this.targetLine.visible = false;
    root.add(this.targetLine);
    // Creature controls (Accessibility → Direction Guides), each in its creature's own colour: a
    // small dot on the cell each steered creature will step into next turn…
    this._stepMarkerGeo = new THREE.SphereGeometry(STEP_MARKER_RADIUS_CM, 16, 12);
    this._stepMarkerMats = new Map(); // colour -> material
    this.stepMarkers = [];
    // …thin lines from its cell's centre to each cell it could step into…
    const lines = (opacity, depthTest = true) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STEP_LINES_MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(STEP_LINES_MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
      const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, depthTest }));
      l.frustumCulled = false;
      l.renderOrder = 3;
      l.visible = false;
      root.add(l);
      return l;
    };
    this.stepLines = lines(0.45);
    // …and, while it moves, a line from the cell it left to the one it's moving into
    this.moveLines = lines(0.8);
    // aimed Eat / Excrete (hold Y / B): lines to each choice, drawn over the blocks (what's eaten
    // is usually solid), and a dot on the chosen one (also over the blocks): see _padAim
    this._aim = null; // { kind: 'eat' | 'excrete', button, stick } while its button is held
    this.aimLines = lines(0.7, false);
    this.aimLines.renderOrder = 4;
    this.aimDots = [];
    // Accessibility → View Internal: the selected / controlled creatures' inventories, inside them
    this.inventoryView = new InventoryView(this.world, root);
    // XR grab: creatures held in the hands, out of the world (see _grabCreature)
    this.heldBodies = new HeldBodies(this.world, root);
    // Options → Accessibility → XR Control Guides: labels beside the XR controllers' buttons
    this.controllerGuide = new ControllerGuide(this.scene);
    // a new grid mode (World.setGridMode): every wireframe takes the new block shape
    onGridChange(() => {
      for (const hl of [this.placeHL, this.deleteHL]) buildWireframe(hl);
      if (this._touchBallGeo) {
        // the XR touch balls are the new cell too
        this._touchBallGeo.dispose();
        this._touchBallGeo = createBlockGeometry();
        for (const ball of this._touchBalls) ball.geometry = this._touchBallGeo;
        if (this._ballWireGeo) {
          this._ballWireGeo.dispose();
          this._ballWireGeo = new THREE.EdgesGeometry(this._touchBallGeo);
          for (const ball of this._touchBalls) if (ball.userData.wire) ball.userData.wire.geometry = this._ballWireGeo;
        }
      }
      // (after every other listener: the tool icons' own World must have its new shape first)
      queueMicrotask(() => this.setState({ gridMode: gridMode() }));
      // remembered for the next page load (New, Load or a dropped file: whichever world is up)
      try { localStorage.setItem(GRID_MODE_KEY, gridMode()); } catch { /* (no storage) */ }
    });

    // Small origin marker so an empty world still has a reference point.
    const originDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 8),
      new THREE.MeshBasicMaterial({ color: '#5b6577' })
    );
    root.add(originDot);

    this.raycaster = new THREE.Raycaster();
  }

  _initXR() {
    const r = this.renderer;
    const factory = new XRControllerModelFactory();

    // Pointer ray (gray line) for the right controller.
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    this.rayLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#b5b8bd', toneMapped: false }));
    this.rayLine.scale.z = XR_RAY_LENGTH;
    this.rayDot = new THREE.Mesh(new THREE.SphereGeometry(0.003, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    this.rayDot.visible = false;
    // the left controller points at panels too (its trigger presses them): its ray shows only then
    this.rayLineLeft = this.rayLine.clone();
    this.rayLineLeft.visible = false;
    this.rayDotLeft = this.rayDot.clone();

    this.rightHud = new RightHudPanel();
    this.menuPanel = new MenuPanel();
    this.debugTablet = new SidePanel('debug', 'xr-debug'); // Options → Other → Debug, in XR
    this.perfTablet = new SidePanel('performance', 'xr-performance', 800, 760); // the Performance panel, in XR
    this.viewPanel = new ViewPanel(); // back to the Normal view
    this.headerPlaque = new HeaderPlaque(); // the Header Label, low before the chest
    this.scene.add(this.headerPlaque.mesh);
    // the XR panels, like the windowed ones (each with its toggle button): where each docks at
    // first (`home`), its size in the gaze dock (`gazeScale`; docked, held and free: the panel's own dockScale), where it is
    // docked now (`dock`: 'left', 'right' or null: free in the room) and where it shows (`on`:
    // that controller, the other when that one's missing, 'gaze' without controllers, or null)
    this._panels = {
      options: { panel: this.menuPanel, home: 'left', gazeScale: 1 },
      performance: { panel: this.perfTablet, home: 'left', gazeScale: 1 },
      debug: { panel: this.debugTablet, home: 'left', gazeScale: 1 },
      view: { panel: this.viewPanel, home: 'left', gazeScale: 1 },
      right: { panel: this.rightHud, home: 'right', gazeScale: 1 },
    };
    for (const e of Object.values(this._panels)) {
      Object.assign(e, { dock: e.home, on: null, fly: null });
      e.panel.mesh.visible = false;
      this.scene.add(e.panel.mesh);
    }
    this._panelGrabs = { left: null, right: null }; // a panel held in that hand's grip (see _takePanel)
    this._gripTaps = { left: null, right: null }; // each grip's last press and tap, for double and triple taps
    this._resizing = null; // the panel (key) whose resize handle a trigger is dragging
    this._resizeHover = null; // the panel whose resize handle the pointer is on
    this._uiHand = null; // whose pointer is on a panel: 'right', 'left' or 'gaze' (see _updateTarget)
    this._uiPress = null; // the hand holding its trigger on a panel (dragging a slider or a resize handle)
    for (const [key, { panel }] of Object.entries(this._panels)) {
      try {
        // each panel's size (drag its corner) is remembered in this browser
        const size = JSON.parse(localStorage.getItem(`xrPanelSize.${key}`));
        if (size) panel.size = size;
      } catch {}
    }
    this._tabletHover = false;
    this._perfHover = false;

    // hands-free XR (no controllers): the gaze points, a 1 s stare clicks (gaze.js); the HUDs
    // float ahead in this group instead of riding on the controllers
    this.gazeDwell = new GazeDwell();
    this.reticle = new GazeReticle();
    this.scene.add(this.reticle.group);
    this.gazeDock = new THREE.Group();
    this.gazeDock.name = 'xr-gaze-dock';
    this.scene.add(this.gazeDock);
    this._gazeDockAnchor = null; // { pos, yaw }: where the dock is heading (it eases there)
    // View Mode → XR: Phone Viewer (two eyes on a phone AR session) and the handheld view
    this.phoneStereo = new PhoneStereo(r, this.scene);
    // XR: Phone AR's DOM overlay: a tap on the menus or HUD (anything but the empty overlay
    // itself) is theirs, not also a tap into the scene (which uses the tool)
    this._onBeforeXRSelect = (e) => {
      if (e.target !== this._uiRoot) e.preventDefault();
    };
    this._uiRoot?.addEventListener('beforexrselect', this._onBeforeXRSelect);
    this.cardboard = new CardboardRig(r, this.camera);
    this.cameraFeed = new CameraFeed(); // the handheld view's passthrough: the rear camera

    for (let i = 0; i < 2; i++) {
      const ctrl = r.xr.getController(i);
      const grip = r.xr.getControllerGrip(i);
      const model = factory.createControllerModel(grip); // (its buttons' nodes: where the XR Control Guides' labels point)
      grip.add(model);
      // the touch ball: a grid cell in front of the controller; a grip with it on a creature
      // picks the creature up, on another block holds the build (_creatureAtHand, _blockAtHand).
      // Placed each frame (_updateHeld): at the build's scale, turned with it
      const ball = new THREE.Mesh(this._touchBallGeo ??= createBlockGeometry(), createTouchBallMaterial());
      ball.raycast = () => {};
      ball.name = 'xr-touch-ball';
      ball.visible = false; // (controllers only: not hands or screen taps)
      ball.renderOrder = 5;
      this.scene.add(ball);
      (this._touchBalls ??= []).push(ball);
      const slot = { ctrl, grip, model, ball, source: null, gripHeld: false };
      ctrl.addEventListener('connected', (e) => {
        // articulated hands and screen taps aren't controllers: they leave the gaze in charge,
        // and their select (pinch, tap) clicks what it is on (see selectstart)
        if (e.data.hand || e.data.targetRayMode === 'screen' || e.data.targetRayMode === 'transient-pointer') return;
        slot.source = e.data;
        ball.visible = true;
        const hand = e.data.handedness === 'left' ? 'left' : 'right';
        this.hands[hand] = slot;
        if (hand === 'right') {
          ctrl.add(this.rayLine);
          this.scene.add(this.rayDot);
        } else {
          ctrl.add(this.rayLineLeft);
          this.scene.add(this.rayDotLeft);
        }
      });
      ctrl.addEventListener('disconnected', () => {
        // a creature it carried goes back into the grid, where it was last held
        for (const h of ['left', 'right']) if (this.hands[h] === slot && this.heldBodies.held.has(h)) this._putHeld(h, this.heldBodies.held.get(h).at);
        for (const h of ['left', 'right']) if (this.hands[h] === slot) this.hands[h] = null;
        ball.visible = false;
        if (this.rayLine.parent === ctrl) ctrl.remove(this.rayLine);
        if (this.rayLineLeft.parent === ctrl) ctrl.remove(this.rayLineLeft);
        // its panels go to the other controller (or the gaze dock) next frame; one it held stays where it is
        for (const h of ['left', 'right']) if (this._panelGrabs[h]?.slot === slot) this._panelGrabs[h] = null;
        for (const e of Object.values(this._panels)) if (e.panel.mesh.parent === ctrl) this.scene.attach(e.panel.mesh);
        slot.source = null;
        slot.gripHeld = false;
        this._beginGrab();
      });
      ctrl.addEventListener('selectstart', () => {
        if (this.hands.right === slot) this._onRightTrigger();
        else if (this.hands.left === slot) this._onLeftTrigger();
        else if (!slot.source && this._gazeMode()) this._onGazeTap();
      });
      ctrl.addEventListener('selectend', () => {
        const hand = this._handOf(slot);
        if (hand) this._releaseUi(hand);
        if (hand === 'right' && this._deleteHold?.source === 'xr' && !this._endDeleteHold('xr')) this.useTool(); // (Delete: on letting go)
      });
      // Grips: a grip touching or pointing at a panel takes the panel, and a double tap docks
      // or undocks panels (see _gripPanelStart); one touching or pointing at a creature picks
      // it up out of the grid, until it's let go (_grabCreature). On another block (touching
      // or pointing at it), one grip drags the build, both rotate and scale it too (Tilt Brush
      // style). On nothing, a grip does nothing.
      ctrl.addEventListener('squeezestart', () => {
        if (this._gripPanelStart(slot)) return;
        if (this._grabCreature(slot)) return;
        const hand = this._handOf(slot);
        if (!hand || !this._blockAtHand(hand, slot)) return; // (on nothing: nothing)
        slot.gripHeld = true;
        this._beginGrab();
      });
      ctrl.addEventListener('squeezeend', () => {
        this._gripPanelEnd(slot);
        this._dropCreature(slot);
        slot.gripHeld = false;
        this._beginGrab();
      });
      this.scene.add(ctrl, grip);
    }
  }

  async _detectXR() {
    if (!navigator.xr) return;
    const check = async (mode) => {
      try {
        return await navigator.xr.isSessionSupported(mode);
      } catch {
        return false;
      }
    };
    const [ar, vr] = await Promise.all([check('immersive-ar'), check('immersive-vr')]);
    const views = availableViews({ phone: this.state.phone, headset: this._headset, xrSupported: ar || vr });
    this.setState({ xrAR: ar, xrVR: vr, xrSupport: ar || vr ? (ar ? 'immersive-ar' : 'immersive-vr') : null, views });
  }

  _bindEvents() {
    const el = this.renderer.domElement;
    this._onResize = () => {
      if (this.renderer.xr.isPresenting) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.controls?.handleResize(); // trackball maths use the canvas size
      this.wake();
    };
    // paused, the picture is drawn only when something changes it (_tick): the camera turning or zooming too
    for (const type of ['pointerdown', 'pointermove', 'wheel']) el.addEventListener(type, () => this.wake(), { passive: true });
    this._ro = new ResizeObserver(this._onResize);
    this._ro.observe(this.container);
    this._onResize();

    this._onPointerMove = (e) => {
      if (this._press && this._deleteHold?.source === 'mouse' && Math.hypot(e.clientX - this._press.x, e.clientY - this._press.y) > CLICK_MAX_MOVE_PX) this._cancelDeleteHold(); // (a drag: it orbits)
      const rect = el.getBoundingClientRect();
      this.mouse = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      if (this.state.gamepadAim || this.state.menuFocus) this.setState({ gamepadAim: false, menuFocus: null });
    };
    this._onPointerLeave = () => (this.mouse = null);
    this._onPointerDown = (e) => {
      unlockAudio();
      // a right click, released where it was pressed, deselects (_onPointerUp); a right drag orbits
      if (e.button === 2) this._rightPress = { x: e.clientX, y: e.clientY, id: e.pointerId };
      if (e.button !== 0) return;
      this._onPointerMove(e);
      // the dimmed backdrop lets clicks through to the canvas: a click beside the pause
      // panel resumes the game (without also using the tool)
      // (beside the Edit panel: the game goes on, and the click does what it would)
      if (this.state.paused && !this.state.inXR) {
        const { editing } = this.state;
        this.resume();
        if (!editing) return;
      }
      // left drag orbits the camera (like right drag); a left click, released where it was
      // pressed, uses the tool (_onPointerUp)
      this._press = { x: e.clientX, y: e.clientY, id: e.pointerId };
      if (this.state.screen === 'playing' && !this.state.paused && !this.state.inXR) {
        this._updateTarget();
        this._startDeleteHold('mouse'); // (Delete held: the whole cluster; see _updateDeleteHold)
      }
    };
    this._onPointerUp = (e) => {
      if (e.button === 2) {
        const right = this._rightPress;
        this._rightPress = null;
        if (!right || right.id !== e.pointerId || Math.hypot(e.clientX - right.x, e.clientY - right.y) > CLICK_MAX_MOVE_PX) return;
        if (this.state.screen === 'playing' && !this.state.paused && !this.state.inXR) this.cancelSelection();
        return;
      }
      const press = this._press;
      this._press = null;
      if (e.button !== 0 || !press || press.id !== e.pointerId) return this._cancelDeleteHold();
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > CLICK_MAX_MOVE_PX) return this._cancelDeleteHold(); // a drag: it moved the camera
      if (this.state.screen === 'playing' && !this.state.paused && !this.state.inXR) {
        this._onPointerMove(e);
        this._updateTarget();
        if (!this._endDeleteHold('mouse')) this.useTool();
      } else this._cancelDeleteHold();
    };
    this._onDoubleClick = (e) => {
      if (e.button !== 0 || this.state.screen !== 'playing' || this.state.paused || this.state.inXR) return;
      this._onPointerMove(e);
      this._doubleClickCreature();
    };
    this._onContextMenu = (e) => e.preventDefault();
    this._onKeyDown = (e) => this._handleKey(e);
    // Horizontal scroll switches tools. In the Quest Browser's window mode the Touch
    // thumbstick scrolls instead of appearing as a gamepad, so pushing it left/right
    // arrives here. One step per push: re-armed once no sideways scroll has come in for
    // WHEEL_TOOL_REARM_MS (the stick went back to centre).
    this._onWheel = (e) => {
      // scrolling in once the zoom limit is reached flies forward instead (see _flyForward)
      if (e.deltaY < 0 && Math.abs(e.deltaY) > Math.abs(e.deltaX) && !this.state.inXR) {
        const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 800 : 1; // lines / pages -> px
        this._flyForward(-e.deltaY * unit * FLY_M_PER_WHEEL_PX);
        return;
      }
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 1) return;
      e.preventDefault();
      const now = performance.now();
      const armed = now - (this._wheelToolLast ?? -Infinity) > WHEEL_TOOL_REARM_MS;
      this._wheelToolLast = now;
      if (armed && this.state.screen === 'playing' && !this.state.paused && !this.state.inXR) {
        this.cycleTool(e.deltaX > 0 ? 1 : -1);
      }
    };

    el.addEventListener('wheel', this._onWheel, { passive: false });

    // drag a save file or a template onto the page to load it (see openDroppedFile)
    this._onDragOver = (e) => {
      if (![...(e.dataTransfer?.types ?? [])].includes('Files')) return;
      e.preventDefault(); // allow the drop
      e.dataTransfer.dropEffect = 'copy';
    };
    this._onDrop = (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      e.preventDefault(); // don't let the browser open the file
      if (this.state.inXR) return;
      this.openDroppedFile(file);
    };
    window.addEventListener('dragover', this._onDragOver);
    window.addEventListener('drop', this._onDrop);
    el.addEventListener('pointermove', this._onPointerMove);
    el.addEventListener('pointerleave', this._onPointerLeave);
    el.addEventListener('pointerdown', this._onPointerDown);
    el.addEventListener('pointerup', this._onPointerUp);
    el.addEventListener('dblclick', this._onDoubleClick);
    el.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  _handleKey(e) {
    const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (typing && e.key !== 'Escape') return;
    const s = this.state;
    if (s.screen !== 'playing') return;
    if (e.key === 'Tab' && !s.inXR && (s.editing || !s.paused)) {
      // Tab: the Edit panel, with the focus; again: closed
      e.preventDefault();
      if (s.editing) this.closeEdit();
      else this.openEdit();
      return;
    }
    if (s.editing) return void this._keyEdit(e);
    if (s.paused && !typing && this._keyMenu(e)) return; // arrows / Enter / Space / Backspace in the pause menu
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      if (!s.paused) this.pause();
      else if (s.menu !== 'main') this.menuAction('back');
      else this.resume();
      return;
    }
    if (s.paused) return;
    if (e.key === '`' || e.key === '~' || e.code === 'Backquote') {
      // ` / ~: the Debug panel on / off
      e.preventDefault();
      this.toggleDebug();
      playTick();
      return;
    }
    if (this._keyCreatureDown(e)) {
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyG') {
      // G: Direction Guides on / off
      e.preventDefault();
      this.toggleDirectionGuides();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.cycleTool(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.cycleTool(-1);
    } else if (/^[0-9]$/.test(e.key) && !e.altKey) { // (Alt + 2, 3: View Mode, viewKeys.js)
      const i = e.key === '0' ? 9 : Number(e.key) - 1; // 1–9 = tools 1–9, 0 = tool 10
      if (i < TOOLS.length) this.selectTool(i);
    }
  }

  /**
   * Keyboard navigation of the pause menu: Up / Down (or W / S) move the focus, by the grid (a row of a dropdown's
   * choices at a time, keeping to the column), Left / Right (or A / D) go across the choices or nudge a focused slider, Enter / Space press the focused button, Backspace (or Esc) goes back.
   * Returns true when the key was used. With nothing focused, Enter keeps its old meaning (Back / Resume).
   */
  _keyMenu(e) {
    const s = this.state;
    const model = menuModel(s);
    const items = pageFocusables(model);
    if (!items.length) return false;
    const idx = items.findIndex((it) => it.id === s.menuFocus);
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const up = k === 'ArrowUp' || k === 'w', down = k === 'ArrowDown' || k === 's';
    if (up || down) {
      e.preventDefault();
      const next = idx < 0 ? (down ? 0 : items.length - 1) : stepCell(focusCells(model, items), idx, down ? 'down' : 'up');
      this.setState({ menuFocus: items[next].id });
      playTick();
      return true;
    }
    const left = k === 'ArrowLeft' || k === 'a', right = k === 'ArrowRight' || k === 'd';
    const slider = items[idx]?.slider;
    if (slider && (left || right)) {
      e.preventDefault();
      this._setSlider(items[idx].id, slider.value + (right ? 1 : -1) * slider.step); // one notch
      playTick();
      return true;
    }
    // on a dropdown's choice: across its row, stopping at the ends (Esc / Backspace close the dropdown)
    const cells = focusCells(model, items);
    if ((left || right) && cells[idx]?.choice) {
      e.preventDefault();
      const next = stepCell(cells, idx, left ? 'left' : 'right');
      if (next !== idx) {
        this.setState({ menuFocus: items[next].id });
        playTick();
      }
      return true;
    }
    // Left: closes an open dropdown, else the open section the focus is in, else like the Back button
    // (closes Options on its main screen); Right on a button with an arrow (a submenu) or a closed dropdown or
    // section opens it, and on a toggle (On / Off, …) presses it
    if ((left || k === 'Escape' || k === 'Backspace') && s.dropdown) {
      e.preventDefault();
      this._closeDropdown();
      return true;
    }
    if ((left || k === 'Escape' || k === 'Backspace') && sectionOf(model, s.menuFocus)) {
      e.preventDefault();
      this._closeSection();
      return true;
    }
    if (left) {
      e.preventDefault();
      if (s.menu !== 'main') this._keyMenuGo('back');
      else this.resume();
      return true;
    }
    const it = items[idx];
    if (right && (it?.submenu || it?.toggle || (it?.dropdown && !it.dropdown.open) || (it?.section && !it.section.open))) {
      e.preventDefault();
      this._keyMenuGo(items[idx].id);
      return true;
    }
    if (k === 'Escape' && idx >= 0 && s.menu !== 'main') {
      e.preventDefault();
      this._keyMenuGo('back'); // keyboard-driven: keep a focus on the screen we return to
      return true;
    }
    if (k === 'Backspace') {
      e.preventDefault();
      if (s.menu !== 'main') this._keyMenuGo('back');
      return true;
    }
    if ((k === 'Enter' || k === ' ') && idx >= 0) {
      e.preventDefault();
      if (!slider) this._keyMenuGo(items[idx].id);
      return true;
    }
    return false;
  }

  /**
   * Presses a menu button from the keyboard. On opening another screen it focuses that screen's first item;
   * on going back, the button that led to the screen just left (e.g. Display →).
   */
  _keyMenuGo(id) {
    const before = this.state.menu;
    this.menuAction(id);
    const s = this.state;
    const pick = parsePick(id);
    if (pick && s.paused) return this.setState({ menuFocus: pick.id }); // back on the dropdown's button
    if (!s.paused || s.menu === before) return;
    const items = focusables(menuModel(s));
    const focus = items.find((it) => it.id === before) ?? items.find((it) => it.id !== 'back' && it.id !== MENU_TOGGLE) ?? items[0];
    this.setState({ menuFocus: focus?.id ?? null });
  }

  // ---------------------------------------------------------------- game actions
  /** Whether Options is open (pausing the game; the Edit panel's focus pauses it too: state.editing). */
  isMenuOpen(s = this.state) {
    return s.screen === 'playing' && s.paused && !s.editing && !s.cameraPanel;
  }

  // ---------------------------------------------------------------- Controls → Camera Tracking (eye/)
  _head = new HeadTracker();
  _tracker = null; // the webcam's, read each frame (EyeTracker, eye/tracker.js)
  _lean = new THREE.Vector3(); // Head Tracking's, on camera.position now (world), while _leaning
  _facing = new THREE.Quaternion(); // the camera's own, under Head Turning's turn, while _leaning
  _leaning = false;

  /** App.jsx's useCameraTracking, as it changes: the cameras, home, and whether either feature is at work. */
  setTracking({ tracker, home, cameras, cameraError, headTracking, headTurning }) {
    this._tracker = tracker;
    this._head.setHome(home);
    this._head.setSmoothing(this.state.headSmoothing, this.state.eyeSmoothing);
    if (!headTracking && !headTurning) this._head.reset();
    this.setState({ cameras, cameraError, tracksHead: headTracking, turnsHead: headTurning });
  }

  /** The Camera Tracking panel, opened (Controls → Camera Tracking, or Alt + C): Options closes, the game paused till it's closed. */
  openCameraPanel() {
    const s = this.state;
    if (s.screen !== 'playing' || s.inXR || !s.camera || s.cameraPanel) return;
    this._cancelDeleteHold();
    this.setState({ paused: true, editing: false, cameraPanel: true, dropdown: null });
    if (!s.paused) playPause();
  }

  closeCameraPanel() {
    if (!this.state.cameraPanel) return;
    this.setState({ cameraPanel: false });
    this.resume();
  }

  /** The camera back where its controls have it, Head Tracking's lean and Head Turning's turn off (_headCamera). */
  _straighten() {
    if (this._leaning) {
      this.camera.position.sub(this._lean);
      this.camera.quaternion.copy(this._facing);
    }
    this._leaning = false;
  }

  /** Head Tracking's lean and Head Turning's turn, over where the controls have the camera, for this frame's picture. */
  _headCamera(now, dt) {
    const s = this.state;
    if (!s.tracksHead && !s.turnsHead) return;
    this._head.read(this._tracker.latest);
    const turn = s.turnsHead ? this._head.turning(dt, s.turnMultiplier) : null;
    this._facing.copy(this.camera.quaternion);
    this._lean.set(0, 0, 0);
    this._leaning = true;
    this._leanCamera(now, dt);
    if (turn) turnCamera(this.camera, turn);
    this.camera.updateMatrixWorld();
  }

  /** Head Tracking: the camera leaned by the head's offset from home, for this frame's picture, not into a block. */
  _leanCamera(now, dt) {
    const s = this.state;
    const offset = s.tracksHead ? this._head.offset(dt) : null;
    if (!offset) return;
    const cam = this.camera, root = this.worldRoot;
    this._lean.set(offset.x, offset.y, offset.z).multiplyScalar(0.01 * s.headParallax).applyQuaternion(cam.quaternion);
    const from = root.worldToLocal(cam.position.clone()); // cm, lattice space
    const to = root.worldToLocal(cam.position.clone().add(this._lean));
    const away = from.clone().sub(root.worldToLocal(this.controls.target.clone()));
    this.cameraCollider ??= new CameraCollider(this.world);
    const { pos } = this.cameraCollider.resolve(from, to, now, Infinity, away, this._pov ? new Set(this._bodyOf(this._pov.creature)) : null);
    this._lean.copy(root.localToWorld(pos)).sub(cam.position);
    cam.position.add(this._lean);
  }

  _startPlaying() {
    unlockAudio();
    this.setState({ screen: 'playing', paused: false, menu: 'main' });
  }

  /** The gear button (the HUD's in XR): open Options, pausing the game, or close it, resuming. */
  toggleMenu() {
    if (this.state.screen !== 'playing') return;
    if (this.isMenuOpen()) this.resume();
    else this.pause();
  }

  pause() {
    if (this.state.screen !== 'playing') return;
    const was = this.state.paused; // (by the Edit panel)
    this.setState({ paused: true, editing: false, menu: 'main', page: 0, dropdown: null, menuFocus: MENU_TOGGLE }); // (the gear lit, top left: the keys and pad step on from it)
    if (!was) playPause();
  }

  resume() {
    if (this.state.screen !== 'playing') return;
    this.setState({ paused: false, editing: false, menu: 'main' });
    playResume();
  }

  // ---------------------------------------------------------------- the Edit panel's focus (windowed)
  // As physics-sandbox-threejs's: opened (Tab, gamepad X with nothing selected, its pencil) or clicked in,
  // it has the keys and the gamepad, the game paused and the rest dimmed, till it's closed or a
  // click is elsewhere.

  /** Whether the Edit panel has anything to choose (Creative's blocks, the selected creature's actions). */
  _editHasItems(s = this.state) {
    return this.toolsAvailable(s) || s.actions.eat.length > 0 || !!s.actions.excrete || s.actions.mate.length > 0;
  }

  /** Opens the Edit panel with the focus, its pencil lit (nothing in it to choose: only opens it). */
  openEdit() {
    if (!this.state.rightHudOpen) this.setState({ rightHudOpen: true });
    if (this._editHasItems()) this.focusEdit(EDIT_TOGGLE);
    else playTick();
  }

  /** Gives the (open) Edit panel the focus, control `id` lit (null: none yet). */
  focusEdit(id = null) {
    const s = this.state;
    if (s.screen !== 'playing' || s.inXR || this.isMenuOpen(s)) return;
    this._cancelDeleteHold();
    this.setState({ paused: true, editing: true, menuFocus: id });
    if (!s.paused) playPause();
  }

  /** Closes the Edit panel to its pencil; the game goes on. */
  closeEdit() {
    this.setState({ rightHudOpen: false });
    if (this.state.editing) this.resume(); // (saves the options too)
  }

  /** Presses the Edit panel's control `id` (a click, Enter, the gamepad's A): 'edit', 'tools', 'eat', 'excrete', 'mate' or 'tool:<index>'. */
  editAction(id) {
    if (id === EDIT_TOGGLE) return this.state.editing ? this.closeEdit() : this.toggleRightHud();
    const act = { eat: () => this.selectedEat(), excrete: () => this.selectedExcrete(), mate: () => this.selectedMate() }[id];
    if (act) {
      // (a creature's action: seen at once, so the game goes on)
      if (this.state.editing) this.resume();
      return act();
    }
    this.focusEdit(id);
    if (id === 'tools') this.toggleToolsOpen();
    else this.selectTool(Number(id.slice('tool:'.length)));
  }

  /**
   * Steps the Edit panel's lit control by the rows as they're drawn: `dy` rows down (round from the last
   * to the pencil), to the one nearest its left edge; `dx` along the blocks. On the Block dropdown, right opens it and left closes it.
   */
  _stepEdit(dx, dy) {
    const { menuFocus, toolsOpen } = this.state;
    if (dx && menuFocus === 'tools') return void ((dx > 0) !== toolsOpen && this.toggleToolsOpen());
    const items = [...(document.querySelector('.right-panel')?.querySelectorAll('[data-edit-id]') ?? [])].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.editId, x: r.left, y: r.top };
    });
    if (!items.length) return;
    const at = items.find((it) => it.id === menuFocus);
    let to = items[0]; // (nothing lit: from the pencil)
    if (at && dx) {
      const blocks = items.filter((it) => it.id.startsWith('tool:')), i = blocks.indexOf(at);
      if (i < 0) return;
      to = blocks[(i + dx + blocks.length) % blocks.length];
    } else if (at) {
      const rows = [];
      for (const it of items) {
        const row = rows.find((q) => Math.abs(q[0].y - it.y) < 4);
        if (row) row.push(it);
        else rows.push([it]);
      }
      const row = rows[(rows.findIndex((q) => q.includes(at)) + dy + rows.length) % rows.length];
      to = row.reduce((a, b) => (Math.abs(b.x - at.x) < Math.abs(a.x - at.x) ? b : a));
    }
    this.setState({ menuFocus: to.id });
    playTick();
  }

  /** A key while the Edit panel has the focus: the arrows or WASD step, Enter / Space choose, Esc / Backspace close it. */
  _keyEdit(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const step = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] }[k];
    const choose = k === 'Enter' || k === ' ', close = k === 'Escape' || k === 'Backspace';
    if (!step && !choose && !close) return;
    e.preventDefault();
    if (step) this._stepEdit(...step);
    else if (close) this.closeEdit();
    else if (!e.repeat && this.state.menuFocus) this.editAction(this.state.menuFocus);
  }

  /** The gamepad while the Edit panel has the focus: the D-pad or left stick steps, A chooses, B (or X again) closes it, Start goes to Options. */
  _padEdit(edge, ax) {
    const flick = (arm, v) => {
      if (this[arm] !== false && Math.abs(v) > 0.6) {
        this[arm] = false;
        return Math.sign(v);
      }
      if (Math.abs(v) < 0.3) this[arm] = true;
      return 0;
    };
    const sy = flick('_padStickArmed', ax(1)), sx = flick('_padStickArmedX', ax(0));
    const dy = edge(13) ? 1 : edge(12) ? -1 : sy, dx = edge(15) ? 1 : edge(14) ? -1 : sx;
    if (edge(9)) return this.pause();
    if (edge(1) || edge(2)) return this.closeEdit();
    if (edge(0) && this.state.menuFocus) return this.editAction(this.state.menuFocus);
    if (dy) this._stepEdit(0, dy);
    else if (dx) this._stepEdit(dx, 0);
    else if (edge(0)) this._stepEdit(0, 1); // (nothing lit: the pencil)
  }

  /**
   * Whether the tools can be picked: with Options → Other → Creative on, under Observer controls. Else
   * the Select tool is the one in use (_activeTool), with no selector shown.
   */
  toolsAvailable(s = this.state) {
    return s.creative && s.controlSchema !== 'creature';
  }

  /** The tool in use: the picked one while tools can be picked (toolsAvailable), else Select. */
  _activeTool(s = this.state) {
    return this.toolsAvailable(s) ? TOOLS[s.toolIndex] : SELECT_TOOL;
  }

  /** Options → Other → Creative: off, the tool selector goes and Select is the tool (the selection stays). */
  setCreative(on) {
    this.setState({ creative: on });
    if (!on && TOOLS[this.state.toolIndex].id !== TOOL.SELECT) this.setState({ toolIndex: TOOLS.indexOf(SELECT_TOOL) });
    this._hudMessage = null;
  }

  cycleTool(dir) {
    if (!this.toolsAvailable()) return;
    const n = TOOLS.length;
    this.selectTool((this.state.toolIndex + dir + n) % n);
  }

  selectTool(i) {
    if (i === this.state.toolIndex || !this.toolsAvailable()) return;
    if (TOOLS[this.state.toolIndex].id === TOOL.SELECT) this._setSelected([]); // leaving Select drops the selection
    this.setState({ toolIndex: i });
    this._hudMessage = null;
    playTick();
  }

  /** Tools can be used once the opening countdown has finished (game time >= 0). */
  toolsReady(s = this.state) {
    return s.gameTime >= 0;
  }

  useTool() {
    if (!this.toolsReady()) return false;
    const tool = this._activeTool();
    const t = this.target;
    if (tool.id === TOOL.SELECT) return this._useSelect(t);
    if (!t) return false;
    let ok = false;
    if (tool.block && t.place && t.placeFree) {
      ok = this.world.add(t.place[0], t.place[1], t.place[2], tool.block);
      if (ok) playPlace(this._soundAt({ x: t.place[0], y: t.place[1], z: t.place[2] }));
    } else if (tool.id === TOOL.DELETE && t.block) {
      const where = this._soundAt(t.block);
      ok = this.world.remove(t.block.x, t.block.y, t.block.z);
      if (ok) playDelete(where);
    }
    if (ok) {
      this._syncCount();
      this._pulse(0.35, 25);
    }
    return ok;
  }

  // ---------------------------------------------------------------- Select tool
  // Two phases: 'select' (click a creature to select it) and 'target' (click an empty cell on
  // a surface the creature can walk on: it Walks there and stays selected, so it can be sent
  // on again; clicking empty space or anything else deselects it).
  // Clicking anything else in 'target' (or empty space) just clears the selection.

  /** The Edit panel's (windowed and XR) pencil button, outside its focus: shows it, or hides all but the button; remembered. */
  toggleRightHud() {
    if (!this.state.rightHudOpen && !this.state.inXR) this.openEdit();
    else {
      this.setState({ rightHudOpen: !this.state.rightHudOpen });
      playTick();
    }
    this._saveOptions();
  }

  /**
   * Per frame: what the selected creatures could do now (state.actions, for the Edit panel /
   * HUD): Eat, with a free head slot and something edible next to it (the distinct types); Excrete,
   * with an item in its tail's slot and an empty cell next to the tail (what it would come out
   * as). And which input to show their buttons for (state.inputDevice). Only set when it changes.
   */
  _updateActions() {
    const s = this.state;
    const eat = new Set(), mate = new Set();
    let excrete = null;
    if (s.screen === 'playing' && this.toolsReady(s)) {
      for (const c of this.selected) {
        if (this.world.get(c.x, c.y, c.z) !== c) continue;
        for (const { partner } of mateChoices(this.world, c)) mate.add(partner.type);
        if (this.world.freeSlotFor(c)) for (const b of edibleNeighbors(this.world, c)) eat.add(b.type);
        const tail = this.world.clusterOf(c).at(-1);
        if (!excrete && tail.inventory && excretableCells(this.world, c).length) excrete = excretedType(tail.type, tail.inventory);
      }
    }
    const actions = { eat: [...eat].sort(), excrete, mate: [...mate].sort() };
    const inputDevice = s.inXR && !this.screenUI(s) ? 'xr' : s.gamepadAim ? 'pad' : 'mk';
    const touchInput = lastWasTouch();
    if (JSON.stringify(actions) !== JSON.stringify(s.actions) || inputDevice !== s.inputDevice || touchInput !== s.touchInput) this.setState({ actions, inputDevice, touchInput });
  }

  /** The input glyphs (inputIcons.js tokens) for Consume, Excrete and Mate on `device` ('mk', 'pad', 'xr'). */
  static ACTION_GLYPHS = {
    mk: { eat: ['key:E'], excrete: ['key:Q'], mate: ['key:X'] },
    pad: { eat: ['pad:Y'], excrete: ['pad:B'], mate: ['pad:A'] },
    xr: { eat: ['xr:B'], excrete: ['xr:A'], mate: ['xr:X'] },
  };

  /** Whether a selected creature could Mate now (the Edit panel's Mate shows): then its button (X, gamepad A, XR X) does that. */
  _canMate() {
    return this.state.actions?.mate?.length > 0;
  }

  /**
   * Mate: each selected creature that can (Fertile, one of its kind beside it: sim.js
   * mateChoices) starts mating, with the partner whose block is `cell` (an aimed choice) or
   * else its first. Plays "ineffective" when none can.
   */
  selectedMate(cell = null) {
    if (!this.selected.length || !this.toolsReady()) return false;
    let did = false;
    for (const c of this.selected) {
      const choices = mateChoices(this.world, c);
      const pick = cell ? choices.find((x) => x.cell === cell || (x.cell.x === cell.x && x.cell.y === cell.y && x.cell.z === cell.z)) : choices[0];
      if (pick && startMate(this.world, c, pick.partner)) did = true;
    }
    if (!did) playSfx('ineffective', 0);
    return did;
  }

  /** The Edit panel's (windowed and XR) Block dropdown: opens or closes the tools; remembered. */
  toggleToolsOpen() {
    this.setState({ toolsOpen: !this.state.toolsOpen });
    playTick();
    this._saveOptions();
  }

  /** HUD label for the current tool (the Select tool shows its phase). */
  toolLabel(s = this.state) {
    if (s.controlSchema === 'creature') {
      // Creature controls: who you're controlling (Select still sends it somewhere)
      const c = this._controlled?.[0];
      return c ? `Controlling ${blockProps(c.type).name}` : 'Critter controls';
    }
    const tool = this._activeTool(s);
    if (tool.id !== TOOL.SELECT) return tool.label;
    return s.selectPhase === 'target' ? 'Select: pick a target' : 'Select';
  }

  /**
   * Debug panel content: properties of the selected creature, or else of the block under the
   * pointer. Returns { title, rows: [[key, value]] }.
   */
  debugInfo() {
    const sel = this.selected[0];
    const b = sel ?? this.target?.block ?? null;
    if (!b) return { title: 'Nothing selected or targeted', rows: [] };
    const fmt = (v) => (Array.isArray(v) ? `[${v.join(', ')}]` : v && typeof v === 'object' ? `[${v.x}, ${v.y}, ${v.z}]` : String(v));
    const name = TOOLS.find((t) => t.block === b.type)?.label ?? b.type;
    const rows = [
      ['Type', `${name} ('${b.type}')`],
      ['Cell', fmt([b.x, b.y, b.z])],
      ['Index', b.index],
      ['Critter', isCreature(b.type) ? 'yes' : 'no'],
    ];
    const cluster = this.world.clusterOf(b); // its cluster, right now
    rows.push(['Cluster size', `${cluster.length} block${cluster.length === 1 ? '' : 's'}`]);
    // Rendering: Smooth draws a big cluster in chunks (clusterBody.js CHUNKING): the one this block is in
    const body = this.world.clusterBodies.enabled ? this.world.clusterBodies.bodyOf(b) : null;
    rows.push(['Smooth body', !this.world.clusterBodies.enabled ? 'off (Rendering: Blocky)' : !body ? 'none (drawn on its own)'
      : `${body.blocks.length} block${body.blocks.length === 1 ? '' : 's'}${body.chunk ? ` (a chunk, +${body.halo?.length ?? 0} halo)` : ''}`]);
    if (b.movedTurn != null) rows.push(['Last moved', `turn ${b.movedTurn}`]);
    if (needsOfType(b.type)) {
      // this block's needs (needs.js): every block of a critter has its own
      const n = needsOf(b), t = needsOfType(b.type);
      const head = this.world.clusterOf(b)[0];
      rows.push(['HP', `${n.hp} / ${t.hp}`]);
      rows.push(['Sate', `${Math.round(n.sate)} / ${MAX_SATE}${head.hungerIn != null ? ` (pang in ${head.hungerIn})` : ''}`]);
      rows.push(['Quench', `${Math.round(n.quench)} / ${MAX_QUENCH}${head.thirstIn != null ? ` (pang in ${head.thirstIn})` : ''}`]);
      rows.push(['Breath', `${Math.round(n.breath)} / ${MAX_BREATH}${canBreathe(this.world, this.world.clusterOf(b)) ? '' : ' (walled in: losing it)'}`]);
    }
    if (b.type === BLOCK.WOOD) {
      // a tree's thirst (sim.js treePang): this block's Quench, and its tree's on average
      const tree = this.world.clusterOf(b).filter((x) => x.type === BLOCK.WOOD);
      rows.push(['Quench', `${Math.round(b.quench ?? MAX_QUENCH)} / ${MAX_QUENCH} (tree: ${Math.round(treeQuench(tree))})`]);
    }
    rows.push(['Buffs', b.buffs?.length ? b.buffs.map(describeBuff).join(', ') : 'none']);
    if (isCreature(b.type)) {
      const t = blockProps(b.type), left = (b.segmentOf ?? b).flight ?? t.flightTurns;
      rows.push(['Flies', canFly(b) && !t.fly ? 'yes (Flight buff)' : !t.fly ? 'no'
        : t.flightTurns == null ? 'yes (its type)' : `${left > 0 ? 'yes' : 'no, worn out'} (${left} of ${t.flightTurns} turns of flight left)`]);
    }
    rows.push(['Inventory', b.inventory ? (TOOLS.find((t) => t.block === b.inventory)?.label ?? b.inventory) : 'empty']);
    if (b.type === BLOCK.WOOD || isCreature(b.type)) {
      rows.push(['Cluster slots', `${cluster.filter((x) => x.inventory).length} of ${cluster.length} full`]);
    }
    if (isChainCreature(b.type)) {
      const segs = this.world.squirmyOf.get(b)?.segments ?? [b];
      const i = segs.indexOf(b);
      rows.push(['Segment', `${i + 1} of ${segs.length}${b.isHead ? ' (head)' : b.isTail ? ' (tail)' : ''}`]);
      if (!b.isHead) rows.push(['Behavior', `${segs[0].behavior ?? '—'} (the head's)`]);
    }
    if (isCreature(b.type) && (b.isHead)) {
      rows.push(['Behavior', b.behavior ?? '—']);
      rows.push(['Assigned', b.isAssignedBehavior ? 'yes (by the player)' : 'no (forages for Berries)']);
      if (b.sightRadius != null) rows.push(['Sight radius', `${b.sightRadius} blocks`]);
      rows.push(['Front', b.front ? fmt(b.front) : '—']);
      rows.push(['Floor', b.floor ? fmt(b.floor) : 'none']);
      if (b.walkTarget) rows.push(['Walk target', fmt(b.walkTarget)]);
      if (b.walkStuck) rows.push(['Walk stuck', `${b.walkStuck} turn(s)`]);
      if (b.trappedTurns) rows.push(['Trapped for', `${b.trappedTurns} turn(s)`]);
      if (b.waitTurns != null) rows.push(['Wait left', `${b.waitTurns} turn(s)`]);
    }
    return { title: `${sel ? 'Selected' : 'Targeted'}: ${name}`, rows };
  }

  /**
   * Sets the Select tool's selection. A newly selected creature waits (Wait behavior) until you
   * give it an order (send it somewhere, Wander, steer it) or deselect it; deselected, it goes
   * back to what it was doing (`heldBehavior`), unless its behavior changed meanwhile.
   * `targeting`: the Select tool goes on to pick where it walks (its 'target' phase; by default
   * whenever something is selected).
   */
  _setSelected(list, targeting = list.length > 0) {
    for (const c of this.selected) {
      c.isSelected = false;
      // deselected: no longer under orders, unless it is still on its way somewhere
      if (!list.includes(c) && c.behavior !== BEHAVIOR.WALK) c.isAssignedBehavior = false;
    }
    for (const c of list) {
      c.isSelected = true; // lets the sim hold it at the end of a walk (endWalk)
      c.isAssignedBehavior = true; // the Select tool put it in Wait: no foraging while selected
    }
    for (const c of this.selected) {
      if (list.includes(c)) continue;
      if (c.behavior === BEHAVIOR.WAIT && c.heldBehavior) c.behavior = c.heldBehavior;
      delete c.heldBehavior;
      delete c.waitTurns;
    }
    for (const c of list) {
      if (this.selected.includes(c) || c.heldBehavior) continue;
      c.heldBehavior = c.behavior;
      c.behavior = BEHAVIOR.WAIT; // (until an order, or it's deselected: then heldBehavior again)
    }
    this.selected = list;
    const type = list[0]?.type ?? null; // (the Header Label names it: a re-render when it changes)
    if (this.state.selectedType !== type) this.setState({ selectedType: type });
    // Creature controls follow the selection; with nothing selected, back to Observer
    if (this.state.controlSchema === 'creature') {
      if (list.length) {
        this._setControlled(list);
        if (this._pov && !list.includes(this._pov.creature)) this._startCreatureView(list[0]); // the view follows
      } else this.setControlSchema('observer');
    }
    this._setTargeting(targeting && list.length > 0);
  }

  /**
   * The Select tool's phase: 'target' (pick where the selection walks: the target dot and its
   * dotted line) or 'select' (pick a creature; one that's selected stays selected). Switching
   * between Observer and Creature controls goes back to 'select'.
   */
  _setTargeting(on) {
    this._targeting = on;
    const phase = on ? 'target' : 'select';
    if (this.state.selectPhase !== phase) this.setState({ selectPhase: phase });
  }

  /**
   * Gamepad Y / Touch B: each selected creature eats the block in front of it (its `front`
   * side; for a Squirmy, its head's), or else the edible block next to it closest to its front, if its
   * head's inventory slot is free. If none of them can, "ineffective" plays.
   */
  selectedEat() {
    if (!this.selected.length || !this.toolsReady()) return false;
    const quarry = this._pointedQuarry();
    if (quarry) return this._sendAfter(quarry, { hunt: true }); // (pointing at a creature to send them after: they hunt it)
    this._cancelWalks();
    let ate = false;
    for (const c of this.selected) {
      if (creatureEatNearby(this.world, c)) ate = true;
    }
    if (ate) this._syncCount();
    else playSfx('ineffective', 0);
    return ate;
  }

  /**
   * Gamepad / Touch Y (Wander) and X (Wait): sets the behavior of every selected creature
   * (a Squirmy's is its head's) while it stays selected. Wander drops any walk target, and
   * becomes what the creature keeps doing once deselected; Wait (as on selecting) holds it
   * still until it is deselected. Plays assign.wav for Wander and wait.wav for Wait, or
   * ineffective.wav with nothing selected.
   */
  selectedBehavior(behavior) {
    if (!this.selected.length || !this.toolsReady()) {
      playSfx('ineffective', 0);
      return false;
    }
    for (const c of this.selected) {
//    if (c.behavior === BEHAVIOR.TRAPPED) continue; // can't wander off while walled in
      c.behavior = behavior;
      c.isAssignedBehavior = true;
      delete c.waitTurns; // X's Wait lasts until deselected
      if (behavior === BEHAVIOR.WANDER) {
        c.heldBehavior = BEHAVIOR.WANDER; // what it resumes if put back in Wait and deselected
        delete c.walkTarget;
        delete c.walkStuck;
      }
    }
    const where = this._soundAt(this.selected[0]);
    if (behavior === BEHAVIOR.WANDER) playAssign(where);
    else playWait(where);
    return true;
  }

  // ---------------------------------------------------------------- creature view (Creature controls)

  /**
   * Creature controls' camera: the Observer camera, but orbiting `creature`'s head and carried
   * along with it; it starts close, above and behind it (see _updateCreatureView). Already in
   * the view: it moves to `creature` (placed close again). Not in XR (the headset is the
   * camera there).
   */
  _startCreatureView(creature) {
    if (this._immersive) return;
    this._straighten();
    // the camera flies in from where it is now (the reverse of the zoom out back to Observer),
    // turning from what it looks at now to the head as it goes
    const zoomIn = { pos: this.camera.position.clone(), up: this.camera.up.clone(), look: this._lookPoint(), t: 0 };
    this._lookBlend = null;
    if (this._pov) {
      Object.assign(this._pov, { creature, desired: null, head: null, zoomIn });
      return;
    }
    const c = this.controls;
    this._pov = {
      creature,
      desired: null, // where the orbit puts the camera (world space; before collisions pull it in)
      head: null, // the head's position last frame (world space)
      zoomIn, // while flying in: where from (world space), and how far along (0–1, over ZOOM_OUT_S)
      saved: { pos: this.camera.position.clone(), target: c.target.clone(), up: this.camera.up.clone(), minDistance: c.minDistance },
    };
    c.noPan = true; // (it stays on the head)
    c.minDistance = POV_MIN_DISTANCE_M;
  }

  /**
   * Back to the orbiting camera, where it was before the creature's view. `zoomOut`: instead it
   * stays where it is, turns to orbit the world's origin, and moves out from there to the
   * distance it had before (see _stepZoomOut).
   */
  _endCreatureView({ zoomOut = false } = {}) {
    const p = this._pov;
    if (!p) return false;
    this._straighten();
    this._pov = null;
    const { pos, target, up, minDistance } = p.saved;
    if (zoomOut) {
      this.controls.noPan = false;
      this.controls.minDistance = minDistance;
      this._orbitOrigin(); // (turning to it over the zoom out)
      this._camSafe = this.worldRoot.worldToLocal(this.camera.position.clone()); // sweeps on from here
      const from = this.camera.position.distanceTo(this.controls.target), to = pos.distanceTo(this.controls.target);
      this._zoomOut = to > from ? { from, to, t: 0 } : null;
      return true;
    }
    this.camera.position.copy(pos);
    this.camera.up.copy(up);
    this.controls.target.copy(target);
    this.controls.noPan = false;
    this.controls.minDistance = minDistance;
    this.camera.lookAt(target);
    this._camSafe = null; // a jump: no collision sweep from the creature's head
    this._stopControlsMomentum();
    this.controls.update();
    return true;
  }

  /**
   * Per frame (instead of the Observer camera's own update): the orbit target is the creature's
   * head as drawn (sliding), and the camera is carried along by however far it moved, so it
   * keeps its own heading as the creature turns. The trackball, the right stick and the zoom
   * then orbit and zoom about it as in Observer controls. Where the orbit wants the camera
   * (`desired`) is kept apart from where it's drawn: the camera is swept out from the head to
   * there through the camera collider (the creature's own blocks left out), so walls and
   * ceilings pull it in, and it goes back out once they're gone.
   */
  _updateCreatureView(now, dt) {
    const p = this._pov, c = p.creature;
    if (this.world.get(c.x, c.y, c.z) !== c) {
      // it's gone (died, deleted, a new world): on to another controlled creature, else back to Observer
      const next = (this._controlled ?? []).find((o) => o !== c && this.world.get(o.x, o.y, o.z) === o);
      if (next) this._startCreatureView(next);
      else if (this.state.controlSchema === 'creature') this.setControlSchema('observer');
      else this._endCreatureView();
      return;
    }
    const root = this.worldRoot;
    const centre = this.world.renderedPosition(c, now, new THREE.Vector3()); // cm, lattice space
    const head = root.localToWorld(centre.clone());
    if (!p.desired) {
      // first frame: close above and behind it, its up as up
      const q = this.world.eyes.state.get(c)?.q ?? _povQ.identity();
      const frame = q.clone().multiply(_povTurn);
      p.desired = root.localToWorld(POV_BOOM.clone().applyQuaternion(frame).add(centre));
      this.camera.up.set(0, 1, 0).applyQuaternion(frame).applyQuaternion(root.getWorldQuaternion(_povQ));
      this._stopControlsMomentum();
    } else p.desired.add(head.clone().sub(p.head));
    p.head = head;
    this.controls.target.copy(head);
    this.camera.position.copy(p.desired);
    this.controls.update();
    p.desired.copy(this.camera.position);
    this._settleCamera(dt, p.desired, head);
    const want = root.worldToLocal(p.desired.clone());
    this.cameraCollider ??= new CameraCollider(this.world);
    // (dt Infinity: a block that comes near pushes it straight out; it's swept afresh each frame anyway)
    const { pos } = this.cameraCollider.resolve(centre, want, now, Infinity, want.clone().sub(centre), new Set(this._bodyOf(c)));
    this.camera.position.copy(root.localToWorld(pos));
    const z = p.zoomIn;
    if (!z) return void this.camera.lookAt(head);
    // flying in (the reverse of the zoom out): drawn from where the camera was, eased into where
    // the view has it; its up blends too, for this frame's look only (the orbit keeps its own)
    z.t = Math.min(1, z.t + dt / ZOOM_OUT_S);
    if (z.t >= 1) p.zoomIn = null;
    const e = THREE.MathUtils.smootherstep(z.t, 0, 1);
    const orbitUp = this.camera.up.clone();
    this.camera.position.lerpVectors(z.pos, this.camera.position, e);
    this.camera.up.lerpVectors(z.up, orbitUp, e);
    if (this.camera.up.lengthSq() < 1e-6) this.camera.up.copy(orbitUp); // (turning right over: no blend half way)
    this.camera.lookAt(_povLook.lerpVectors(z.look, head, e));
    this.camera.up.copy(orbitUp);
  }

  /** Where the camera is looking: the point on its view line as far off as its orbit target. */
  _lookPoint() {
    const cam = this.camera;
    return cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(cam.position.distanceTo(this.controls.target)).add(cam.position);
  }

  /**
   * Per frame (Observer controls, after the orbit's own update): after leaving a creature's view
   * the camera turns from what it was looking at (the head) to its new orbit target (the origin)
   * over ZOOM_OUT_S, eased, instead of all at once. The orbit itself already orbits the new
   * target; this only turns the view.
   */
  _applyLookBlend(dt) {
    const b = this._lookBlend;
    if (!b) return;
    b.t = Math.min(1, b.t + dt / ZOOM_OUT_S);
    if (b.t >= 1) this._lookBlend = null;
    this.camera.lookAt(_povLook.lerpVectors(b.from, this.controls.target, THREE.MathUtils.smootherstep(b.t, 0, 1)));
  }

  // ---------------------------------------------------------------- control schemas

  /** R3: Observer → Creature controls (needs a selected creature), or back. */
  toggleControlSchema() {
    if (this.state.controlSchema === 'creature') return this.setControlSchema('observer');
    if (!this.selected.length) {
      playSfx('ineffective', 0);
      return false;
    }
    return this.setControlSchema('creature');
  }

  /**
   * Switches control schema (controls.js): 'creature' puts the selected creatures under the
   * player's control and takes on the first one's view (the camera orbits it, up close).
   * Back to 'observer' leaves that view: the camera goes back where it was, orbiting the
   * world's origin.
   */
  setControlSchema(id) {
    if (this.state.controlSchema === id) return false;
    const quiet = this._quietSchema; // (a controlled creature carried in XR: out and back in, unheard, the zoom kept)
    if (id === 'observer') {
      if (!this._endCreatureView({ zoomOut: true })) this._orbitOrigin();
      if (!quiet) this._xrPovZoom(null);
    } else if (this.selected[0]) {
      this._startCreatureView(this.selected[0]);
      if (!quiet) this._xrPovZoom(this.selected[0]);
    }
    this._setControlled(id === 'creature' ? this.selected : []);
    this.setState({ controlSchema: id });
    this._setTargeting(this.selected.length > 0); // Select: on to where the selection walks (in either controls)
    if (!quiet) playSfx(id === 'creature' ? 'controlCreature' : 'controlObserver', 0);
    return true;
  }

  /**
   * Double-clicking a creature (any block of it, under the mouse) switches the mode. In
   * Observer controls: it becomes the selection and you take control of it (its view). In
   * Creature controls: one you're controlling lets go (back to Observer); another creature
   * is taken over instead (the view moves to it).
   */
  _doubleClickCreature() {
    if (!this.mouse) return false;
    this.raycaster.setFromCamera(this._viewMouse(), this.camera);
    this.raycaster.far = DESKTOP_RAY_LENGTH;
    return this._switchToCreature(this._creatureOf(this._pick()?.block));
  }

  /**
   * A double-click (XR: a double trigger press) on `creature` switches the mode, as
   * _doubleClickCreature says. Returns whether it did anything (nothing for no creature).
   */
  _switchToCreature(creature) {
    if (!creature) return false;
    const creatureControls = this.state.controlSchema === 'creature';
    if (creatureControls && this._controlled?.includes(creature)) return this.setControlSchema('observer');
    if (this.selected.length !== 1 || this.selected[0] !== creature) this._setSelected([creature], false); // (taking its view: Select picks creatures, not targets)
    if (creatureControls) {
      playSfx('controlCreature', 0); // (the view followed the selection)
      return true;
    }
    return this.setControlSchema('creature');
  }

  /**
   * Per frame after leaving a creature's view: the camera moves out from the origin (along
   * the line it's on) to its old distance over ZOOM_OUT_S, easing in and out. The trackball,
   * the sticks and collisions still apply on top; a new creature view ends it.
   */
  _stepZoomOut(dt) {
    const z = this._zoomOut;
    if (!z) return;
    if (this._pov) return void (this._zoomOut = null);
    const before = z.from + (z.to - z.from) * THREE.MathUtils.smootherstep(z.t, 0, 1);
    z.t = Math.min(1, z.t + dt / ZOOM_OUT_S);
    const after = z.from + (z.to - z.from) * THREE.MathUtils.smootherstep(z.t, 0, 1);
    const off = this.camera.position.clone().sub(this.controls.target);
    off.setLength(off.length() * (after / before)); // (relative: zooming meanwhile still counts)
    this.camera.position.copy(this.controls.target).add(off);
    if (z.t >= 1) this._zoomOut = null;
  }

  /**
   * The camera stays where it is, but orbits the world's origin from now on, turning to look at
   * it over ZOOM_OUT_S (_applyLookBlend), not at once.
   */
  _orbitOrigin() {
    this._lookBlend = this._immersive ? null : { from: this._lookPoint(), t: 0 }; // (XR: the headset is the camera)
    this.controls.target.copy(this.worldRoot.localToWorld(new THREE.Vector3()));
    this._stopControlsMomentum();
    this.controls.update();
    this._applyLookBlend(0); // (this frame still looks where it did)
  }

  /**
   * The creatures the sticks / WASD steer: the controlled ones (Creature controls), else the
   * selected ones (a selected creature can be steered too; it goes on as before when it isn't).
   */
  _steerTargets() {
    return this.state.controlSchema === 'creature' ? this._controlled ?? [] : this.selected;
  }

  /**
   * A new order for the selected creatures (Eat, Excrete): one on its way somewhere (Walk, sent
   * with Select) stops there and waits instead.
   */
  _cancelWalks() {
    for (const c of this.selected) {
      if (c.behavior !== BEHAVIOR.WALK) continue;
      delete c.walkTarget;
      delete c.pursue;
      delete c.hunt;
      delete c.walkStuck;
      c.behavior = BEHAVIOR.WAIT;
      c.heldBehavior = BEHAVIOR.WANDER;
    }
  }

  /** The creatures the player controls (Creature controls): flagged for the sim (isControlled, steer). */
  _setControlled(list) {
    for (const c of this._controlled ?? []) {
      delete c.isControlled;
      delete c.steer;
    }
    this._controlled = [...list];
    for (const c of this._controlled) c.isControlled = true;
  }

  /**
   * Creature controls: the left stick (`sx`, `sy`: right, down) steers each controlled
   * creature relative to the camera: up is away from the camera, right is screen right. A
   * walker's direction is kept along the ground it's on (perpendicular to "up": away from its
   * floor block, or from the world's centre when it has none); a flyer goes straight where the
   * camera looks. But when one of the cells it could step into (the step lines) lies that way
   * on screen, it goes there: the line nearest the stick's direction as drawn, so a step up a
   * ledge or a wall goes where it looks like it goes. Kept (`creature.steer`) until its next
   * turn uses it (sim: steeredCell), so a quick flick between turns still counts.
   */
  _steerControlled(sx, sy) {
    if (!sx && !sy) return;
    this._steerStick = [sx, sy]; // (for the step lines; cleared each gamepad poll)
    const toLattice = this.worldRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
    const screenRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).applyQuaternion(toLattice);
    const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion).applyQuaternion(toLattice);
    for (const c of this._steerTargets()) {
      const fwd = this._viewDirTo(c, toLattice), right = screenRight.clone();
      if (!canFly(c)) {
        // (on a wall or under a ledge "up" is away from that, not from the world's centre)
        const up = c.floor ? new THREE.Vector3(...c.floor).negate() : new THREE.Vector3(c.x, c.y, c.z);
        if (up.lengthSq() < 1e-6) up.set(0, 1, 0);
        up.normalize();
        fwd.addScaledVector(up, -fwd.dot(up));
        // looking straight down at it: "forward" is the screen's up instead
        if (fwd.lengthSq() < 0.01) fwd.copy(screenUp).addScaledVector(up, -screenUp.dot(up));
        right.addScaledVector(up, -right.dot(up));
      }
      const dir = right.normalize().multiplyScalar(sx).addScaledVector(fwd.normalize(), -sy);
      if (dir.lengthSq() < 1e-6) continue;
      dir.normalize();
      c.steer = this._steerAlongLine(c, sx, sy) ?? [dir.x, dir.y, dir.z];
    }
  }

  /**
   * Creature controls, L3 held: each controlled creature steps the way that goes most nearly
   * away from the camera (the largest share of the view direction, in 3D) of the cells it could
   * step into; with none it's steered straight along the view, so it bumps.
   */
  _steerAway() {
    const toLattice = this.worldRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const c of this._steerTargets()) {
      const look = this._viewDirTo(c, toLattice);
      let best = null, bestDot = 0; // (never toward the camera)
      for (const t of steppableCells(this.world, c)) {
        const d = new THREE.Vector3(t.x - c.x, t.y - c.y, t.z - c.z).normalize();
        const dot = d.dot(look);
        if (dot <= bestDot) continue;
        best = d;
        bestDot = dot;
      }
      const dir = best ?? look;
      c.steer = [dir.x, dir.y, dir.z];
    }
  }

  /**
   * The way from the camera (the headset, in XR) to creature `c`, in lattice space (`toLattice`:
   * the build's world rotation, inverted), unit length: "away from me" as you see it, wherever
   * you look. Right on top of it: where the camera looks.
   */
  _viewDirTo(c, toLattice) {
    const d = this.worldRoot.localToWorld(toCm(c.x, c.y, c.z, new THREE.Vector3())).sub(this.camera.getWorldPosition(new THREE.Vector3()));
    if (d.lengthSq() < 1e-10) this.camera.getWorldDirection(d);
    return d.applyQuaternion(toLattice).normalize();
  }

  /**
   * The step (lattice offset) from `c` to the cell it could step into whose line on screen is
   * nearest the stick's direction (`sx`, `sy`: right, down), within STEER_SCREEN_COS; null if
   * none.
   */
  _steerAlongLine(c, sx, sy) {
    let best = null, bestCos = STEER_SCREEN_COS;
    for (const { t, cos } of this._stepCosines(c, sx, sy) ?? []) {
      if (cos <= bestCos) continue;
      best = toCm(t.x - c.x, t.y - c.y, t.z - c.z, new THREE.Vector3()).normalize().toArray(); // (as drawn: steeredCell compares in cm)
      bestCos = cos;
    }
    return best;
  }

  /** Each cell `c` could step into, with its cosine on screen (along the way it heads: _stepAim): see _screenCosines. */
  _stepCosines(c, sx, sy) {
    return this._screenCosines(c, steppableCells(this.world, c), sx, sy, (t) => this._stepAim(c, t));
  }

  /**
   * Where `c`'s step to cell `t` heads along the ground it walks on: for an edge step (Cube
   * mode: over a corner, up a step, round onto a wall's other side) its part along `c`'s floor
   * (the part toward or away from the floor dropped), so going over an edge reads as straight
   * on, the way the stick points; any other step (or no floor): `t` itself.
   */
  _stepAim(c, t) {
    if (!c.floor || !this.world.edgeVia(c, t, c)) return t;
    const d = new THREE.Vector3(t.x - c.x, t.y - c.y, t.z - c.z), len = d.length();
    const n = new THREE.Vector3(...c.floor).normalize();
    d.addScaledVector(n, -d.dot(n));
    if (d.lengthSq() < 1e-6) return t;
    d.setLength(len);
    return { x: c.x + d.x, y: c.y + d.y, z: c.z + d.z };
  }

  /**
   * Direction Guides: the line of `c`'s step to cell `t`, `f` (0..1) of the way along, as
   * [creature, from, to] segments: straight, or for an edge step (Cube, Hexagonal Prism) the arc round its
   * edge it will slide along (_movePath).
   */
  _stepPath(c, t, f) {
    const pts = this._movePath(c, t, this.world.edgeVia(c, t, c));
    const lens = pts.slice(1).map((b, i) => Math.hypot(b.x - pts[i].x, b.y - pts[i].y, b.z - pts[i].z));
    let left = f * lens.reduce((a, b) => a + b, 0);
    const out = [];
    for (let i = 0; i < lens.length && left > 1e-9; i++) {
      const a = pts[i], b = pts[i + 1], k = Math.min(1, left / lens[i]);
      out.push([c, a, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }]);
      left -= lens[i];
    }
    return out;
  }

  /** The points of a move from `from` to `to`: straight, or (`via`: round an edge, World.edgeVia) along its arc. */
  _movePath(from, to, via) {
    if (!via) return [from, to];
    const pts = [];
    for (let i = 0; i <= EDGE_ARC_SEGMENTS; i++) pts.push(arcPoint(from, to, via, i / EDGE_ARC_SEGMENTS, new THREE.Vector3()));
    return pts;
  }

  /**
   * Each of `cells` (`t`) with the cosine (`cos`) between the stick's direction (`sx`, `sy`:
   * right, down) and the line from cell `c` to it as drawn on screen (to `aim(t)`, if given);
   * null when `c` is behind the camera. A line seen end-on, or reaching behind the camera, is
   * left out.
   */
  _screenCosines(c, cells, sx, sy, aim = null) {
    const toScreen = (x, y, z) => {
      const p = this.worldRoot.localToWorld(toCm(x, y, z, new THREE.Vector3())).project(this.camera);
      return p.z < 1 ? p : null; // (behind the camera: no use)
    };
    const from = toScreen(c.x, c.y, c.z);
    if (!from) return null;
    const stick = Math.hypot(sx, sy);
    const P = this.camera.projectionMatrix.elements;
    const aspect = P[5] / P[0]; // (from the projection itself: XR's isn't the window's)
    const out = [];
    for (const t of cells) {
      const p = aim ? aim(t) : t;
      const to = toScreen(p.x, p.y, p.z);
      if (!to) continue;
      const vx = (to.x - from.x) * aspect, vy = to.y - from.y; // NDC y is up
      const len = Math.hypot(vx, vy);
      if (len < 1e-6) continue;
      out.push({ t, cos: (vx * sx - vy * sy) / (len * stick) });
    }
    return out;
  }

  /**
   * Creature controls: a dot on the cell each controlled creature will step into on its next
   * turn as it is being steered (sim.js nextSteppedCell); none while it isn't steered, or can't
   * go that way (it bumps instead). Lines run from each one's cell to the cells it could step
   * into (sim.js steppableCells; an edge step's along its arc round the edge: _stepPath): all the way while the stick is at rest; while it's pushed, as far as it points
   * along each (its cosine with the line on screen; with the step in 3D if the creature is
   * behind the camera): all the way when it points right along it, not at all at 90° or more.
   * While it moves, a line runs from the cell it left to the one it's moving into. All in its
   * own colour; only with Accessibility → Direction Guides on.
   */
  _updateStepMarkers() {
    const on = this.state.screen === 'playing' && this.state.directionGuides && !this._aim; // (aiming: its own guides)
    const controlled = on ? this._steerTargets().filter((c) => this.world.get(c.x, c.y, c.z) === c) : []; // (or selected: _steerTargets)
    const markers = controlled.map((c) => ({ c, cell: nextSteppedCell(this.world, c) })).filter((m) => m.cell);
    const draw = (lines, segments) => this._drawGuideLines(lines, segments);
    const stick = this._steerStick;
    const steps = [];
    for (const c of controlled) {
      // the stick at rest: a line all the way to every cell it could step into
      const cosines = !stick ? steppableCells(this.world, c).map((t) => ({ t, cos: 1 })) : this._stepCosines(c, ...stick) ?? steppableCells(this.world, c).map((t) => {
        const d = [t.x - c.x, t.y - c.y, t.z - c.z];
        const st = c.steer ?? [0, 0, 0];
        return { t, cos: (d[0] * st[0] + d[1] * st[1] + d[2] * st[2]) / Math.hypot(...d) };
      });
      for (const { t, cos } of cosines) if (cos > 0) steps.push(...this._stepPath(c, t, cos));
    }
    draw(this.stepLines, steps);
    draw(this.moveLines, controlled.flatMap((c) => {
      const slide = this.world.slideOf(c);
      const pts = slide ? this._movePath(slide.from, slide.to, slide.via) : [];
      return pts.slice(1).map((p, i) => [c, pts[i], p]);
    }));
    this._placeGuideDots(this.stepMarkers, markers);
  }

  /** Fills guide `lines` with `segments` ([creature, from, to]: lattice units), each in its creature's colour. */
  _drawGuideLines(lines, segments) {
    const color = new THREE.Color(), p = new THREE.Vector3();
    const pos = lines.geometry.getAttribute('position'), col = lines.geometry.getAttribute('color');
    const n = Math.min(segments.length, STEP_LINES_MAX);
    for (let i = 0; i < n; i++) {
      const [c, a, b] = segments[i];
      color.set(BLOCK_COLORS[c.type]);
      pos.setXYZ(i * 2, ...toCm(a.x, a.y, a.z, p).toArray());
      pos.setXYZ(i * 2 + 1, ...toCm(b.x, b.y, b.z, p).toArray());
      col.setXYZ(i * 2, color.r, color.g, color.b);
      col.setXYZ(i * 2 + 1, color.r, color.g, color.b);
    }
    pos.needsUpdate = col.needsUpdate = n > 0;
    lines.geometry.setDrawRange(0, n * 2);
    lines.visible = n > 0;
  }

  /**
   * Puts a guide dot (from pool `dots`, grown as needed) on each of `marks` ({ c: creature, cell }),
   * in its creature's colour; the rest hide. `overlay`: drawn over everything (never hidden by blocks).
   */
  _placeGuideDots(dots, marks, { overlay = false } = {}) {
    while (dots.length < marks.length) {
      const m = new THREE.Mesh(this._stepMarkerGeo);
      m.renderOrder = overlay ? 4 : 3; // after the see-through passes
      this.worldRoot.add(m);
      dots.push(m);
    }
    dots.forEach((m, i) => {
      m.visible = i < marks.length;
      if (!m.visible) return;
      const { c, cell } = marks[i];
      const hex = BLOCK_COLORS[c.type], key = overlay ? `${hex}:over` : hex;
      if (!this._stepMarkerMats.has(key)) this._stepMarkerMats.set(key, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: overlay ? 0.9 : 0.75, depthWrite: false, depthTest: !overlay }));
      m.material = this._stepMarkerMats.get(key);
      toCm(cell.x, cell.y, cell.z, m.position);
    });
  }

  // ---------------------------------------------------------------- aimed Eat / Excrete
  // Gamepad: hold Y (Eat) or B (Excrete) and the left stick chooses which way, like steering:
  // the block next to the creature to eat, or the empty cell next to its tail to excrete into,
  // whose line on screen is nearest the stick's direction. It happens on letting go of the
  // button; let go without pushing the stick, and it's the usual Eat / Excrete. Meanwhile guide
  // lines run to each choice (drawn over the blocks: what's eaten is usually solid; the stick
  // shortens them toward its way), and the chosen block or cell gets a dot (over the blocks too),
  // in the creature's colour.

  /**
   * Each selected creature's choices for aim `kind` ('eat' | 'excrete'): from where (`from`: the
   * creature, or its tail), to which cells (`steps`: { t, cos }, cos 1 with the stick at rest),
   * and the one the stick picks (`best`; null at rest, or with nothing that way).
   */
  _aimChoices(kind, stick) {
    const out = [];
    for (const c of this.selected) {
      if (this.world.get(c.x, c.y, c.z) !== c) continue;
      const from = kind === 'excrete' ? this.world.clusterOf(c).at(-1) : c;
      const cells = kind === 'eat' ? edibleNeighbors(this.world, c) : kind === 'mate' ? mateChoices(this.world, c).map((x) => x.cell) : excretableCells(this.world, c);
      const steps = stick ? this._screenCosines(from, cells, ...stick) ?? [] : cells.map((t) => ({ t, cos: 1 }));
      let best = null, bestCos = 0;
      if (stick) for (const { t, cos } of steps) if (cos > bestCos) [best, bestCos] = [t, cos];
      out.push({ c, from, steps, best });
    }
    return out;
  }

  /**
   * Holding Y / B (gamepad buttons 3 / 1): starts, follows (the left stick) and, on letting go,
   * carries out an aimed Eat / Excrete. Returns whether one is being aimed (the left stick is
   * taken: no steering meanwhile).
   */
  _padAim(pressed, prev, ax) {
    const s = this.state;
    const ok = s.screen === 'playing' && !s.paused;
    if (this._aim && this._aim.source !== 'pad') return false; // (the keyboard's: _pollKeys)
    if (!this._aim && ok) {
      for (const [button, kind] of [[3, 'eat'], [1, 'excrete'], ...(this._canMate() ? [[0, 'mate']] : [])]) { // (A: Mate, when one could; else the tool)
        if (pressed[button] && !prev[button]) {
          this._aim = { kind, source: 'pad', button, stick: null };
          break;
        }
      }
    }
    const a = this._aim;
    if (!a) return false;
    if (!ok) return void (this._aim = null);
    if (pressed[a.button]) {
      const sx = ax(0), sy = ax(1);
      if (sx || sy) a.stick = [sx, sy]; // (the last way it was pushed counts)
      return true;
    }
    this._finishAim(a); // let go: do it
    return false;
  }

  /**
   * XR: holding the right controller's B / A (Eat / Excrete) works like the gamepad's Y / B
   * (_padAim): the left stick aims it, with Direction Guides showing the ways, and letting go
   * does it (never aimed: the usual Eat / Excrete). Returns whether one is being aimed.
   */
  _xrAim(gp, ax) {
    const s = this.state;
    const ok = s.screen === 'playing' && !s.paused && !!gp;
    if (this._aim && this._aim.source !== 'xr') return false;
    const down = (i) => !!gp?.buttons[i]?.pressed;
    const was = (this._xrAimPrev ??= {});
    if (!this._aim && ok) {
      for (const [button, kind] of [[5, 'eat'], [4, 'excrete']]) {
        if (down(button) && !was[button]) {
          this._aim = { kind, source: 'xr', button, stick: null };
          break;
        }
      }
    }
    was[4] = down(4);
    was[5] = down(5);
    const a = this._aim;
    if (!a) return false;
    if (!ok) return void (this._aim = null);
    // (a left-hand aim, X: Mate: its own controller's button, and the right stick aims: that thumb holds X)
    const held = a.gp ? !!a.gp.buttons[a.button]?.pressed : down(a.button);
    if (held) {
      const stick = a.gp ? (i) => {
        const v = (gp.axes.length >= 4 ? gp.axes[2 + i] : gp.axes[i]) || 0;
        return Math.abs(v) < 0.18 ? 0 : v;
      } : ax;
      const sx = stick(0), sy = stick(1);
      if (sx || sy) a.stick = [sx, sy]; // (the last way it was pushed counts)
      return true;
    }
    this._finishAim(a); // let go: do it
    return false;
  }

  /** Carries out aim `a` (its button / key let go): the way it was aimed, or, never aimed, the usual Eat / Excrete. */
  _finishAim(a) {
    this._aim = null;
    if (!a.stick) return void (a.kind === 'eat' ? this.selectedEat() : a.kind === 'mate' ? this.selectedMate() : this.selectedExcrete());
    if (a.kind === 'mate') {
      // aimed: each creature with the partner its stick picked
      let did = false;
      for (const { c, best } of this._aimChoices('mate', a.stick)) {
        const pick = best && mateChoices(this.world, c).find((x) => x.cell === best);
        if (pick && startMate(this.world, c, pick.partner)) did = true;
      }
      if (!did) playSfx('ineffective', 0);
      return;
    }
    if (!this.selected.length || !this.toolsReady()) return void playSfx('ineffective', 0);
    this._cancelWalks();
    let did = false;
    for (const { c, best } of this._aimChoices(a.kind, a.stick)) {
      if (!best) continue;
      if (a.kind === 'eat' ? creatureEat(this.world, c, best) : this.world.excrete(this.world.clusterOf(c), 'excrete', { cell: best })) did = true;
    }
    if (did) this._syncCount();
    else playSfx('ineffective', 0);
  }

  // ---------------------------------------------------------------- keyboard creature controls
  // WASD / the arrow keys are a left stick (Creature controls: they steer, like _steerControlled;
  // with E or Q held they aim it instead); Shift held is L3 (straight away from the camera: _steerAway). E eats, Q excretes (any controls), on letting go: held
  // with a direction, the way it was aimed (like holding the gamepad's Y / B).

  /** keydown (not typing, playing, not paused): E / Q start an aimed Eat / Excrete; the rest are remembered as held (_pollKeys). Returns whether it used the key. */
  _keyCreatureDown(e) {
    if (e.code === 'KeyE' || e.code === 'KeyQ') {
      if (!e.repeat && !this._aim) this._aim = { kind: e.code === 'KeyE' ? 'eat' : 'excrete', source: 'key', key: e.code, stick: null };
      return true;
    }
    if (e.code === 'KeyX' && this._canMate()) {
      // X: Mate (held with WASD: with which one)
      if (!e.repeat && !this._aim) this._aim = { kind: 'mate', source: 'key', key: e.code, stick: null };
      return true;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!this._steerTargets().length) return false;
      this._keysHeld.add(e.code);
      return true;
    }
    if (!KEY_STICK[e.code]) return false;
    if (this.toolsAvailable() && !this._aim && e.code.startsWith('Arrow')) return false; // (tools to pick: ← / → change them)
    this._keysHeld.add(e.code);
    return true;
  }

  _keysHeld = new Set(); // direction keys held down (_keyCreatureDown)

  _onKeyUp = (e) => {
    this._keysHeld.delete(e.code);
    if (this._aim?.source === 'key' && this._aim.key === e.code) {
      const s = this.state;
      if (s.screen === 'playing' && !s.paused) this._finishAim(this._aim);
      else this._aim = null;
    }
  };

  /** The window lost focus: no key is held any more (its keyup would never come); a key-held aim is dropped. */
  _onBlur = () => {
    this._keysHeld.clear();
    if (this._aim?.source === 'key') this._aim = null;
  };

  /** Per frame (after the gamepad): the held direction keys steer the controlled creatures (Shift: away from the camera), or aim a key-held Eat / Excrete. */
  _pollKeys() {
    const s = this.state;
    if (s.screen !== 'playing' || s.paused) return this._keysHeld.clear();
    const shift = this._keysHeld.has('ShiftLeft') || this._keysHeld.has('ShiftRight');
    if (shift && !this._aim && this._steerTargets().length) return this._steerAway(); // Shift: the way most nearly away from the camera
    let sx = 0, sy = 0;
    for (const code of this._keysHeld) {
      if (!KEY_STICK[code]) continue;
      sx += KEY_STICK[code][0];
      sy += KEY_STICK[code][1];
    }
    const len = Math.hypot(sx, sy);
    if (!len) return;
    sx /= len;
    sy /= len;
    if (this._aim?.source === 'key') this._aim.stick = [sx, sy];
    else if (!this._aim) this._steerControlled(sx, sy);
  }

  /** Per frame: the aimed Eat / Excrete's guide lines, and a dot on the chosen block / cell (both over the blocks); only with Direction Guides on. */
  _updateAimGuides() {
    const a = this.state.screen === 'playing' && this.state.directionGuides ? this._aim : null;
    const choices = a ? this._aimChoices(a.kind, a.stick) : [];
    const segments = [];
    for (const { c, from, steps } of choices) {
      for (const { t, cos } of steps) {
        if (cos > 0) segments.push([c, from, { x: from.x + (t.x - from.x) * cos, y: from.y + (t.y - from.y) * cos, z: from.z + (t.z - from.z) * cos }]);
      }
    }
    this._drawGuideLines(this.aimLines, segments);
    const chosen = choices.filter((x) => x.best);
    this._placeGuideDots(this.aimDots, chosen.map(({ c, best }) => ({ c, cell: best })), { overlay: true });
  }

  /**
   * Gamepad X / right click: cancels the Select tool's orders in the making: every creature is
   * deselected (no target dot, no dotted lines; under Creature controls, back to Observer).
   * Returns whether anything was selected.
   */
  cancelSelection() {
    if (!this.selected.length) return false;
    this._setSelected([]);
    playTick();
    return true;
  }

  /**
   * Gamepad View (Back): toggles Wait for the selected creatures. If they are all waiting, each
   * resumes what it was doing before (its `heldBehavior`: Wander, or Walk on to its target);
   * otherwise each one not yet waiting remembers what it was doing and waits, until View again
   * (or it is deselected). Plays wait.wav / assign.wav, or ineffective.wav with nothing selected.
   */
  selectedToggleWait() {
    if (!this.selected.length || !this.toolsReady()) {
      playSfx('ineffective', 0);
      return false;
    }
    const resume = this.selected.every((c) => c.behavior === BEHAVIOR.WAIT);
    for (const c of this.selected) {
      delete c.waitTurns; // X's Wait (and its end) is up to the player, not a timer
      c.isAssignedBehavior = true;
      if (resume) {
        const next = c.heldBehavior && c.heldBehavior !== BEHAVIOR.WAIT ? c.heldBehavior : BEHAVIOR.WANDER;
        c.behavior = next === BEHAVIOR.WALK && !c.walkTarget && !c.pursue ? BEHAVIOR.WANDER : next;
        c.heldBehavior = c.behavior; // what it carries on with once deselected
      } else if (c.behavior !== BEHAVIOR.WAIT) {
        c.heldBehavior = c.behavior;
        c.behavior = BEHAVIOR.WAIT;
      }
    }
    const where = this._soundAt(this.selected[0]);
    if (resume) playAssign(where);
    else playWait(where);
    return true;
  }

  /**
   * Gamepad B / Touch A: each selected creature excretes the item in its tail's inventory slot
   * (World.excrete on its cluster). If none of them can, "ineffective" plays.
   */
  selectedExcrete() {
    if (!this.selected.length || !this.toolsReady()) return false;
    this._cancelWalks();
    let did = false;
    for (const c of this.selected) {
      if (this.world.excrete(this.world.clusterOf(c), 'excrete')) did = true;
    }
    if (did) this._syncCount();
    else playSfx('ineffective', 0);
    return did;
  }

  /** A cell a selected creature can be sent to: empty, next to the pointed-at walking surface. */
  _isSelectTarget(t) {
    if (!t?.block || !t.place || !t.placeFree) return false;
    // a surface the selected creature walks on, with room for it beside it
    return this.selected.some((creature) => (canWalkOn(creature.type, t.block.type) || canFly(creature)) && canStand(this.world, creature, ...t.place));
  }

  /** The creature a block belongs to: a one-block creature itself, a Buzzy segment's or Squirmy segment's head. Else null. */
  _creatureOf(block) {
    if (block?.segmentOf) return block.segmentOf; // a Buzzy's body segment: the Buzzy
    if (isSingleCreature(block?.type)) return block;
    if (isChainCreature(block?.type)) return this.world.squirmyOf.get(block)?.segments[0] ?? block;
    return null;
  }

  /** Every block of a creature: a Squirmy's or segmented Buzzy's whole body, or the one block. */
  _bodyOf(creature) {
    if (creature.segments?.length) return [creature, ...creature.segments]; // a Buzzy with body segments
    return isChainCreature(creature.type) ? this.world.squirmyOf.get(creature)?.segments ?? [creature] : [creature];
  }

  _useSelect(t) {
    // clicking a creature (any block of it) selects it (in either phase:
    // in 'target' it swaps the selection, rather than sending them after it)
    const creature = this._creatureOf(t?.block);
    if (creature) {
      if (this.selected.length === 1 && this.selected[0] === creature) {
        // already selected ('select' phase after a switch of controls): on to picking its target
        if (this._targeting) return false;
        this._setTargeting(true);
        playTick();
        return true;
      }
      this._setSelected([creature]);
      playWait(this._soundAt(creature)); // selecting puts it in Wait
      return true;
    }
    if (!this.selected.length || !this._targeting) return false; // ('select' phase: only creatures)
    if (!this._isSelectTarget(t)) {
      // clicked something that is neither a creature nor a valid target (or empty space):
      // drop the selection and go back to the Select phase
      this._setSelected([]);
      playTick();
      return false;
    }
    const [x, y, z] = t.place;
    for (const c of this.selected) {
      if (!(canWalkOn(c.type, t.block.type) || canFly(c)) || !canStand(this.world, c, x, y, z)) continue;
      c.behavior = BEHAVIOR.WALK; // replaces the Wait it had while selected (a Squirmy: its head)
      c.isAssignedBehavior = true; // sent by the Select tool: it won't stop to forage on the way
      c.heldBehavior = BEHAVIOR.WALK; // X (Wait) then deselect: carries on walking there
      c.walkTarget = { x, y, z };
      delete c.pursue;
      delete c.hunt;
      delete c.walkStuck;
      delete c.waitTurns;
    }
    // it stays selected, so it can be re-targeted straight away
    playAssign(this._soundAt({ x, y, z }));
    return true;
  }

  /**
   * Consume pointing at creature `quarry` (`hunt`): each selected creature (but it) that can
   * eat it goes after it, every turn heading for the cell beside it wherever it's got to (sim.js
   * pursuitGoal), until given another order or the quarry is gone, and eats it once beside it.
   * It stays selected, to be sent on again. (Clicking another creature selects it instead.)
   */
  _sendAfter(quarry, { hunt = false } = {}) {
    const sent = this.selected.filter((c) => c !== quarry && (!hunt || canEat(c, quarry.type)));
    if (!sent.length) return void playSfx('ineffective', 0); // (none of them could eat it)
    for (const c of sent) {
      c.behavior = BEHAVIOR.WALK;
      c.isAssignedBehavior = true; // (no foraging on the way)
      c.heldBehavior = BEHAVIOR.WALK;
      c.pursue = quarry;
      if (hunt) c.hunt = true; // (beside it, it eats it: sim.js huntBite)
      else delete c.hunt;
      delete c.walkTarget;
      delete c.walkStuck;
      delete c.waitTurns;
    }
    playAssign(this._soundAt(quarry));
    return true;
  }

  /** While Select picks where the selection goes: the creature pointed at, if it's one they could be sent after (not one of them); else null. */
  _pointedQuarry() {
    if (!this._targeting || !this.selected.length || this._activeTool().id !== TOOL.SELECT) return null;
    const c = this._creatureOf(this.target?.block);
    return c && !this.selected.includes(c) ? c : null;
  }

  /**
   * Per frame: a creature that reached where it was sent (sim: 'creatureArrived', as it sets off
   * on its last step) sounds its arrival once that step's slide is over and it stands still.
   */
  _soundArrivals() {
    if (!this._arrivals?.length) return;
    this._arrivals = this._arrivals.filter((c) => {
      if (this.world.get(c.x, c.y, c.z) !== c) return false; // (gone meanwhile: no sound)
      if (this.world.slideOf(c)) return true; // (still moving)
      playCreatureDone(this._soundAt(c));
      return false;
    });
  }

  /** Starts a copy of the target dot that spreads out and fades away over one step animation (it follows the target dot: _showHighlight). */
  _pulseTarget() {
    this._pulseDot(this.targetHL, this.targetHL.material.color, { followsTarget: true });
  }

  /** Once a turn: each Direction Guides dot (a step's, an aimed Eat / Excrete's) pulses like the target dot. */
  _pulseGuideDots() {
    for (const dot of this.stepMarkers) if (dot.visible) this._pulseDot(dot, dot.material.color);
    for (const dot of this.aimDots) if (dot.visible) this._pulseDot(dot, dot.material.color, { overlay: true });
  }

  /**
   * Starts a pulse on dot `dot` (a sphere mesh): a copy of it in `color` that spreads out and fades
   * away over one step animation (_updateSelectionVisuals). `overlay`: drawn over the blocks, like
   * the aim dots. `followsTarget`: it moves with the Select target dot.
   */
  _pulseDot(dot, color, { overlay = false, followsTarget = false } = {}) {
    let p = this._pulses.find((q) => !q.obj.visible);
    if (!p) {
      const obj = new THREE.Mesh(dot.geometry, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false }));
      p = { obj, t0: 0 };
      this.worldRoot.add(p.obj);
      this._pulses.push(p);
    }
    p.obj.geometry = dot.geometry;
    p.obj.material.color.set(color);
    p.obj.material.depthTest = !overlay;
    p.obj.renderOrder = overlay ? 4 : 3;
    p.obj.position.copy(dot.position);
    p.obj.scale.setScalar(1);
    p.obj.visible = true;
    p.followsTarget = followsTarget;
    p.t0 = this.world.time;
  }

  /** Per frame: creatures that are gone drop out of the selection; pulses spread. */
  _updateSelectionVisuals(now) {
    // a selected creature that was deleted, or changed type, drops out of the selection
    const alive = this.selected.filter((creature) => this.world.get(creature.x, creature.y, creature.z) === creature && this._creatureOf(creature));
    if (alive.length !== this.selected.length) this._setSelected(alive, this._targeting);
    for (const p of this._pulses) {
      if (!p.obj.visible) continue;
      const k = (now - p.t0) / (this.world.stepSeconds * 1000);
      if (k >= 1) p.obj.visible = false;
      else {
        p.obj.scale.setScalar(1 + 2 * k); // (it moves with the target dot: _showHighlight)
        p.obj.material.opacity = 0.6 * (1 - k);
      }
    }
  }

  /**
   * Per frame, the camera and the target placed: the selected creatures (a chain's or a Buzzy's whole body; a
   * controlled one too) outlined in yellow, the one pointed at in blue, as the camera sees them (outlines.js).
   */
  _updateOutlines(now) {
    const target = this._hoverCreature;
    const eye = this.worldRoot.worldToLocal(this.camera.getWorldPosition(new THREE.Vector3()));
    this.outlines.update(this.selected.map((c) => this._bodyOf(c)), target && this._bodyOf(target), eye, now);
  }

  /**
   * Per frame, once the target is placed (_updateTarget): a dotted line in each selected
   * creature's colour from its head (as drawn, sliding) to the target dot, along the way its
   * Walk would go (sim.js pathToward; round an edge, its arc); none with no way there.
   */
  _updateTargetLine(now) {
    const heads = this.targetHL.visible && this._targetCell ? this.selected : [];
    const g = this.targetLine.geometry, pos = g.getAttribute('position'), col = g.getAttribute('color');
    const color = new THREE.Color();
    let n = 0;
    for (const c of heads) {
      color.set(BLOCK_COLORS[c.type]);
      const path = this._targetPath(c);
      if (!path) continue; // (no way there: no line, just the dot; a straight one would cut through blocks)
      const pts = [this.world.renderedPosition(c, now, new THREE.Vector3())];
      let prev = { x: c.x, y: c.y, z: c.z };
      for (const cell of path) {
        for (const p of this._movePath(prev, cell, this.world.edgeVia(prev, cell, c)).slice(1)) pts.push(toCm(p.x, p.y, p.z, new THREE.Vector3()));
        prev = cell;
      }
      for (let i = 1; i < pts.length && n < TARGET_LINES_MAX; i++, n++) {
        pos.setXYZ(n * 2, pts[i - 1].x, pts[i - 1].y, pts[i - 1].z);
        pos.setXYZ(n * 2 + 1, pts[i].x, pts[i].y, pts[i].z);
        col.setXYZ(n * 2, color.r, color.g, color.b);
        col.setXYZ(n * 2 + 1, color.r, color.g, color.b);
      }
    }
    this.targetLine.visible = n > 0;
    if (n) {
      pos.needsUpdate = col.needsUpdate = true;
      g.setDrawRange(0, n * 2);
      this.targetLine.computeLineDistances(); // (the dots run on from each head along its path)
    }
  }

  /** Creature `c`'s path to the target cell (pathToward), searched again only when it, the target or the world changed. */
  _targetPath(c) {
    const t = this._targetCell;
    if (!t) return null;
    const key = `${c.x},${c.y},${c.z}>${t.x},${t.y},${t.z}@${this.world.revision}`;
    this._targetPaths ??= new WeakMap();
    const hit = this._targetPaths.get(c);
    if (hit?.key === key) return hit.path;
    const path = pathToward(this.world, c, t);
    this._targetPaths.set(c, { key, path });
    return path;
  }

  /**
   * Left HUD "Mean Diameter": the diameter of a solid ball holding `count` blocks. Each
   * block takes up its grid's cell volume (GRID.volumeCm3), so the ball's volume is count * that and
   * d = 2 * (3 * V / 4π)^(1/3). Returns cm.
   */
  static meanDiameter(count) {
    return 2 * Math.cbrt((3 * GRID.volumeCm3 * count) / (4 * Math.PI));
  }

  /** Formats a Mean Diameter for the HUD, e.g. "Ø 23.4 cm". */
  static formatDiameter(count) {
    return `${Engine.meanDiameter(count).toFixed(1)} cm`;
  }

  /** New / Load: back to the T -3 … 0 countdown (tools and the simulation wait for it, like on page load). */
  _resetClock() {
    if (this._pendingTurn) {
      this._pendingTurn = null; // (a turn of the world being replaced: dropped, sounds and all)
      cancelTurnSounds();
    }
    this._clock = 0;
    this._resumeTime = 0; // Load: the saved game time, taken up when the countdown ends
    this.setState({ gameTime: -COUNTDOWN_SECONDS });
  }

  /** The game time to save: the current turn (during a countdown, the time it will resume at). */
  _savedGameTime() {
    return this.state.gameTime >= 0 ? this.state.gameTime : this._resumeTime || 0;
  }

  /** Game clock: runs only while playing (not while the menu is open). One turn per turnSeconds (Options → Speed). */
  /**
   * Options → Fog: whether Fog is drawn. Off, it's hidden (still in the world: it drifts, and
   * the simulation sees it as before) and the pointer passes through it.
   */
  setFog(on) {
    this.world.setFogShown(on);
    this.setState({ fog: on });
  }

  /** Options → Display → Show Health: HP (red), Sate (orange) and Quench (blue) bars above every critter. */
  setShowHealth(on) {
    this.healthBars.setShown(on);
    this.setState({ showHealth: on });
  }

  /** Sets a menu slider's value (XR pointer, gamepad). */
  _setSlider(id, value) {
    if (value == null) return;
    if (id === 'speed') this.setSpeed(value);
    if (id === 'textSize') this.setTextSize(value);
    if (id === 'xrResolution') this.setXRResolution(value);
    if (id === 'brightness') this.setBrightness(value);
    if (id === 'cameraSpeed') this.setCameraSpeed(value);
    if (id === 'gyroSensitivity') this._setStepped('gyroSensitivity', value, GYRO_SENSITIVITY);
    if (id === 'vibration') this.setVibration(value);
    if (id === 'stereoDepth') this._setStepped('stereoDepth', value, STEREO_DEPTH);
    if (id === 'stereoConvergence') this._setStepped('stereoConvergence', value, STEREO_CONVERGENCE);
    if (id === 'music') this.setMusicVolume(value);
    if (id === 'sound') this.setSoundVolume(value);
    if (id.startsWith('graph:')) this.setGraphView(id.slice(6), value);
  }

  /** Debug → Graphs: sets one of its zoom sliders (`key` of GRAPH_VIEW), snapped to its steps; remembered in this browser. */
  setGraphView(key, value) {
    const spec = GRAPH_VIEW[key];
    if (!spec) return;
    const n = Number(value);
    const v = +(Math.round(THREE.MathUtils.clamp(Number.isFinite(n) ? n : spec.default, spec.min, spec.max) / spec.step) * spec.step).toFixed(4);
    if (v === this.state.graphView[key]) return;
    const view = { ...this.state.graphView, [key]: v };
    saveGraphView(view);
    this.setState({ graphView: view });
  }

  /** Options → Accessibility → Music / Volume: a volume, 0 (off) to 1, snapped to the slider's steps. */
  _volume(v) {
    const n = Number(v);
    const raw = THREE.MathUtils.clamp(Number.isFinite(n) ? n : VOLUME.default, VOLUME.min, VOLUME.max);
    return Math.round(raw / VOLUME.step) / Math.round(1 / VOLUME.step); // (in tenths, so 0.3 is 0.3, not 0.30000000000000004)
  }

  /** Options → Accessibility → Camera Speed: scales the camera's turning (mouse and stick), snapped to the slider's steps. */
  setCameraSpeed(multiplier) {
    const n = Number(multiplier);
    const raw = THREE.MathUtils.clamp(Number.isFinite(n) ? n : CAMERA_SPEED.default, CAMERA_SPEED.min, CAMERA_SPEED.max);
    const v = Math.round(raw / CAMERA_SPEED.step) / Math.round(1 / CAMERA_SPEED.step); // (in tenths, like _volume)
    if (v !== this.state.cameraSpeed) this.setState({ cameraSpeed: v });
  }

  /** A slider's setting `key`: `value` within `spec` ({ min, max, step, default }), snapped to its steps. */
  _setStepped(key, value, spec) {
    const n = Number(value);
    const raw = THREE.MathUtils.clamp(Number.isFinite(n) ? n : spec.default, spec.min, spec.max);
    const v = +(Math.round(raw / spec.step) * spec.step).toFixed(4);
    if (v !== this.state[key]) this.setState({ [key]: v });
  }

  /** Options → Accessibility → Vibration: the controllers' haptics, 0 (off) to 2 (1 as made), snapped to the slider's steps; a buzz at the new strength shows it. */
  setVibration(v) {
    const n = Number(v);
    const raw = THREE.MathUtils.clamp(Number.isFinite(n) ? n : VIBRATION.default, VIBRATION.min, VIBRATION.max);
    v = Math.round(raw / VIBRATION.step) / Math.round(1 / VIBRATION.step); // (in tenths, like _volume)
    if (v === this.state.vibration) return;
    this.setState({ vibration: v });
    for (const hand of ['left', 'right']) this._pulse(0.6, 60, hand);
  }

  setMusicVolume(v) {
    v = this._volume(v);
    if (v !== this.state.musicVolume) this.setState({ musicVolume: v });
  }

  setSoundVolume(v) {
    v = this._volume(v);
    setSoundVolume(v);
    if (v !== this.state.soundVolume) this.setState({ soundVolume: v });
  }

  /**
   * A slider dragged (a pointer held on it, windowed or in XR) to `value`: as _setSlider, except
   * Text Size, which only its label shows until it's let go (commitTextSize): the panels growing
   * under the pointer as it moved would move the slider under it too (as in physics-sandbox-threejs).
   */
  _dragSlider(id, value) {
    if (id !== 'textSize') return this._setSlider(id, value);
    if (value == null) return;
    const n = THREE.MathUtils.clamp(Number(value), TEXT_SIZE.min, TEXT_SIZE.max);
    const v = Math.round(n / TEXT_SIZE.step) * TEXT_SIZE.step;
    if (this.state.textSizeDragged == null) {
      // (let go anywhere on the page: the slider may not hear it; in XR, _releaseUi)
      this._commitOnUp ??= () => this.commitTextSize();
      window.addEventListener('pointerup', this._commitOnUp);
      window.addEventListener('pointercancel', this._commitOnUp);
    }
    if (v !== this.state.textSizeDragged) this.setState({ textSizeDragged: v });
  }

  /** Text Size's slider let go: the size it was dragged to takes effect. */
  commitTextSize() {
    const v = this.state.textSizeDragged;
    if (this._commitOnUp) {
      window.removeEventListener('pointerup', this._commitOnUp);
      window.removeEventListener('pointercancel', this._commitOnUp);
    }
    if (v == null) return;
    this.setState({ textSizeDragged: null });
    this.setTextSize(v);
  }

  /** Options → Accessibility → Text Size: scales the page UI's text (styles.css --text-scale), snapped to the slider's steps. */
  setTextSize(multiplier) {
    const n = Number(multiplier);
    const raw = THREE.MathUtils.clamp(Number.isFinite(n) ? n : TEXT_SIZE.default, TEXT_SIZE.min, TEXT_SIZE.max);
    const v = Math.round(raw / TEXT_SIZE.step) * TEXT_SIZE.step;
    document.documentElement.style.setProperty('--text-scale', String(v));
    if (v !== this.state.textSize) this.setState({ textSize: v });
  }

  /**
   * Options → Display → XR Resolution: the headset's framebuffer scale, snapped to the slider's
   * steps. The browser fixes the framebuffer when an XR session starts; turned down during one,
   * it shows at once while dragging (each eye drawn into less of it: xrViewportScale), and on
   * letting go the session restarts at the new size (_restartXR).
   */
  setXRResolution(scale) {
    const n = Number(scale);
    const raw = THREE.MathUtils.clamp(Number.isFinite(n) ? n : XR_RESOLUTION.default, XR_RESOLUTION.min, XR_RESOLUTION.max);
    const v = Math.round(raw / XR_RESOLUTION.step) / Math.round(1 / XR_RESOLUTION.step); // (in twentieths, like _volume)
    if (!this.renderer.xr.isPresenting) this.renderer.xr.setFramebufferScaleFactor(v);
    if (v !== this.state.xrResolution) this.setState({ xrResolution: v });
    this._applyXRViewportScale();
  }

  /** Options → Display → Brightness: scales the scene's lights (as made × it), snapped to the slider's steps. */
  setBrightness(multiplier) {
    this._setStepped('brightness', multiplier, BRIGHTNESS);
    this._applyBrightness();
  }

  _applyBrightness() {
    for (const [light, base] of this._lights ?? []) light.intensity = base * this.state.brightness;
  }

  /** The share of the session's framebuffer XR Resolution asks for now (xrViewportScale); 1 outside XR. */
  _applyXRViewportScale() {
    const active = this.state.xrResolutionActive;
    xrViewportScale = active ? Math.min(1, this.state.xrResolution / active) : 1;
  }

  /** -1 when the camera's orbiting is inverted (Options → Accessibility: Observer or Control Camera, by the control schema), else 1. */
  _cameraSign() {
    const s = this.state;
    return (s.controlSchema === 'creature' ? s.controlCameraInvert : s.observerCameraInvert) ? -1 : 1;
  }

  /**
   * Options → Speed: sets the speed multiplier (1x = 60 turns a minute), and with it the turn
   * and animation length. 0x: no turns at all (the simulation stands still; the tools still
   * work, their animations at the 1x pace).
   */
  setSpeed(multiplier) {
    const n = Number(multiplier);
    const raw = THREE.MathUtils.clamp(Number.isFinite(n) ? n : SPEED.default, SPEED.min, SPEED.max);
    const v = Math.round(raw / SPEED.step) * SPEED.step; // snap to the slider's steps
    this.turnSeconds = v > 0 ? 60 / (SPEED.turnsPerMinute * v) : Infinity;
    this.world.stepSeconds = STEP_FRACTION * (v > 0 ? this.turnSeconds : 60 / SPEED.turnsPerMinute);
    if (v !== this.state.speed) this.setState({ speed: v });
  }

  _advanceClock(dt) {
    this._continueTurn(); // (a turn spread over frames: its next phases)
    const s = this.state;
    if (s.screen !== 'playing' || s.paused) return;
    // the countdown ticks at the 1x pace when Speed is 0x (else it would never start)
    const turnLength = Number.isFinite(this.turnSeconds) ? this.turnSeconds : s.gameTime < 0 ? 60 / SPEED.turnsPerMinute : Infinity;
    if (!Number.isFinite(turnLength)) return (this._clock = 0); // 0x: no turns (and none saved up for later)
    this._clock = (this._clock || 0) + dt;
    while (this._clock >= turnLength) {
      this._clock -= turnLength;
      const turn = this.state.gameTime + 1;
      this.setState({ gameTime: turn });
      if (turn < 0) playReady(); // countdown…
      else if (turn === 0) {
        playGo(); // …go: tools work from here, the simulation from the next turn
        if (this._resumeTime > 0) {
          this.setState({ gameTime: this._resumeTime }); // a loaded save carries on from its time
          this._resumeTime = 0;
        }
      }
      else {
        this._continueTurn(Infinity); // (the last one, if it's still going: done first)
        beginTurnSounds(); // the turn's sounds are collected…
        this._pendingTurn = { steps: this._turn(turn), length: turnLength, ms: 0 };
        this._continueTurn();
      }
    }
  }

  /**
   * Runs the turn under way (_turn) on, a phase at a time, until it's done or `budgetMs` has gone
   * by: a long turn is spread over the next frames rather than holding one up (the pause at each
   * turn), a quick one is done in its frame as before.
   */
  _continueTurn(budgetMs = TURN_SLICE_MS) {
    const p = this._pendingTurn;
    if (!p) return;
    const t0 = performance.now();
    let done = false;
    try {
      do done = p.steps.next().done;
      while (!done && performance.now() - t0 < budgetMs);
    } catch (e) {
      done = true;
      throw e;
    } finally {
      p.ms += performance.now() - t0;
      if (done) {
        this._pendingTurn = null;
        endTurnSounds(p.length); // …then each plays as often as it happened, spread over the turn
        this.turnMs = p.ms; // (the Performance panel's)
      }
    }
  }

  /**
   * Everything that happens once per turn (`turn` = 1, 2, 3… since New / Load): a generator, one
   * phase per step (_continueTurn), each leaving the world whole, so the turn can stop between any
   * two for a frame.
   */
  *_turn(turn) {
    // each phase is timed (Debug → Performance: the slowest; turnPhases: all of them, ms)
    const phases = (this.turnPhases = {});
    const timed = (name, fn) => {
      const t0 = performance.now();
      const out = fn();
      phases[name] = performance.now() - t0;
      return out;
    };
    const w = this.world;
    w.turn = turn; // moves this turn are stamped with it (Water settling)
    timed('changeLog', () => w.trimChangeLog()); // the change log only needs to reach back to the oldest stuck rule
    yield;
    timed('buffs', () => w.tickBuffs()); // buffs count down a turn (and wear off)
    yield;
    const moved = timed('groups', () => stepGroups(w)); // detached groups fall toward the origin first…
    yield;
    timed('water', () => { for (const m of stepWater(w, moved)) moved.add(m); }); // …then Water flows…
    yield;
    timed('mush', () => { for (const m of stepMush(w, moved)) moved.add(m); }); // …Glop, Slop and Plop now and then ooze down like it…
    yield;
    timed('sink', () => { for (const m of stepSink(w, moved)) moved.add(m); }); // …sinkable creatures (Crawlies) sink through Water…
    yield;
    timed('fog', () => { for (const m of stepFog(w, moved)) moved.add(m); }); // …Fog clusters settle down, whole…
    yield;
    timed('nimbusDrift', () => { for (const m of stepNimbusDrift(w, moved)) moved.add(m); }); // …Nimbus clouds drift west…
    yield;
    timed('needs', () => stepNeeds(w)); // …critters get hunger and thirst pangs (with nothing left to lose: hurt, and maybe die)…
    yield;
    timed('flight', () => stepFlight(w)); // …flyers in the air tire (worn out, they fall), and rest once they land…
    yield;
    for (const g of w.ofType(BLOCK.GLOWY)) if (!g.segmentOf) this.painPulses.spawn(w, g, 'glow', w.time); // (each Glowy pulses light green)
    timed('creatures', () => stepSoloCreatures(w, moved)); // …then one-block creatures (one that just fell with its group waits)…
    yield;
    timed('squirmies', () => stepSquirmies(w, moved)); // …and Squirmies crawl as chains, head first…
    yield;
    timed('sight', () => stepSight(w)); // …and every creature clears the Fog it can see (it shrinks away, then goes)…
    yield;
    timed('digest', () => w.digest()); // …what creatures swallowed moves a block along their bodies…
    yield;
    timed('eggs', () => stepEggs(w)); // …Eggs count down, and hatch…
    yield;
    timed('wood', () => stepWood(w, turn)); // …then watered trees grow Wood (or Berries)…
    yield;
    timed('dirt', () => stepDirt(w, turn)); // …then Dirt soaks up leftover settled Water and turns to Moss (Plop: to Wood)…
    yield;
    if (this.state.rain) timed('rain', () => stepRain(w, turn)); // …a raindrop appears far out now and then (Options → Other → Rain)…
    yield;
    timed('nimbus', () => stepNimbus(w, turn)); // …and every 3rd turn each Nimbus may rain one Water below it
    yield;
    timed('count', () => this._syncCount()); // rain, Nimbus and growth add blocks: keep the HUD's count (and diameter) current
    yield;
    this.popHistory.record(turn, w); // (Debug → Graphs)
    if (this.targetHL.visible) this._pulseTarget(); // Select tool: a turn tick on the pointed-at target…
    this._pulseGuideDots(); // …and on the Direction Guides' dots
  }

  /**
   * A new world from `template` (default: NEW_SCENE_TEMPLATE) in grid mode `grid` (grids.js;
   * default: the current one), from `seed` if given (World.generateNew); `name`: where it
   * came from, for the message.
   */
  newScene(template = undefined, name = null, grid = gridMode(), seed = undefined) {
    this._resetClock();
    this.world.setGridMode(grid);
    this._resetPlayerView();
    this.world.generateNew(template, { seed });
    this._syncCount();
    this._startPlaying();
    playLoad();
    if (name) this.toast(`New world from template "${name}"`);
  }

  /**
   * A file dropped on the page: a save file (World.toJSON) is loaded; a template (see
   * parseTemplate) generates a new world from it; anything else gets an error message.
   */
  async openDroppedFile(file) {
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      return this.toast(`"${file.name}" isn't a JSON file`, 'error');
    }
    if (isSaveData(data)) return this.importJSON(data, file.name);
    const { template, grid, seed, error } = parseTemplate(data);
    if (template) return this.newScene(template, file.name, grid ?? gridMode(), seed);
    this.toast(`"${file.name}" isn't a save file or a template (${error})`, 'error');
  }

  async refreshSaves() {
    this.setState({ saves: null, savesError: null });
    try {
      const saves = await listSaves();
      this.setState({ saves });
    } catch (e) {
      this.setState({ savesError: e.message || String(e) });
    }
  }

  async saveAs(rawName) {
    const name = rawName ? normalizeSaveName(rawName) : timestampName();
    if (!name) return this.toast('Please enter a file name', 'error');
    try {
      await writeSave(name, this.exportJSON());
      this._startPlaying();
      playSave();
      this.toast(`Saved ${this.world.size} blocks as "${displayName(name)}"`);
    } catch (e) {
      this.toast(e.message || 'Save failed', 'error');
    }
  }

  async loadFile(name) {
    try {
      const data = await readSave(name);
      this.importJSON(data, name);
    } catch (e) {
      this.toast(e.message || 'Load failed', 'error');
    }
  }

  importJSON(data, name = 'file') {
    try {
      const { loaded, skipped } = this.world.fromJSON(data);
      this._resetClock();
      const time = Number(data?.gameTime);
      if (Number.isFinite(time) && time > 0) this._resumeTime = Math.floor(time); // resumes after the countdown
      this._resetPlayerView();
      this._syncCount();
      this._startPlaying();
      playLoad();
      this.toast(`Loaded ${loaded} blocks from "${displayName(name)}"${skipped ? ` (${skipped} invalid skipped)` : ''}`);
    } catch (e) {
      this.toast(e.message || 'Invalid save file', 'error');
    }
  }

  /** The save file: the world's blocks, plus the game time (turns played). */
  exportJSON() {
    return { ...this.world.toJSON(), gameTime: this._savedGameTime() };
  }

  menuAction(id, arg) {
    if (id === MENU_TOGGLE) return this.toggleMenu(); // (the gear, lit with the keys or a pad)
    if (id === PERFORMANCE_TOGGLE) return this.togglePerformance();
    if (this.state.menuError) this.setState({ menuError: null });
    const s = this.state;
    // New, Load-file and Save play their own sounds; everything else ticks.
    if (!/^(savenew|save:|load:|pick:new:)/.test(id)) playTick();
    const pick = parsePick(id);
    if (pick) {
      if (isDisabledChoice(menuModel(s), id)) return; // a choice this device can't use
      const camera = pick.id === 'camera' ? cameraChoices(s)[Number(pick.choice)]?.value : undefined;
      if (camera === ALLOW_CAMERAS) return this.allowCameras?.(); // (the browser's prompt; the list stays open, to choose from once they're named)
      // a choice from a dropdown's list, which then closes
      this.setState({ dropdown: null });
      if (pick.id === 'camera') return this.setState({ camera: camera ?? '' });
      if (pick.id === 'gamepad') return this.setGamepad(padChoices(s.gamepads)[Number(pick.choice)]?.value);
      if (pick.id === 'theme') return this.setTheme(pick.choice);
      if (pick.id === 'background') return this._setBackground(pick.choice);
      if (pick.id === 'materials') return this._setMaterials(pick.choice);
      if (pick.id === 'view') return this.selectView(pick.choice);
      if (pick.id === 'new') return this.newScene(undefined, null, pick.choice); // New: a world in the grid mode picked
      return;
    }
    // New, Gamepad, Camera, Theme, View Mode, Background and Materials open (or close) their dropdowns; any other button closes one
    if (id === 'new' || id === 'gamepad' || id === 'camera' || id === 'theme' || id === 'view' || id === 'background' || id === 'materials') return this.setState({ dropdown: s.dropdown === id ? null : id });
    if (s.dropdown) this.setState({ dropdown: null });
    if (id === 'load' || id === 'save') {
      this.setState({ menu: id, page: 0 });
      return this.refreshSaves();
    }
    // File, Controls, Display, Accessibility, Other and About open (or close) their sections, closing any other
    if (id === 'file' || id === 'controls' || id === 'display' || id === 'accessibility' || id === 'other' || id === 'about') return this.setState({ section: s.section === id ? null : id });
    if (id.startsWith(LINK_PREFIX)) return openLink(id);
    if (id === 'directionGuides') return this.toggleDirectionGuides();
    if (id === 'controllerGuide') return this.setState({ controllerGuide: !s.controllerGuide });
    if (id === 'viewInternal') return this.setState({ viewInternal: !s.viewInternal });
    if (id === 'observerCamera') return this.setState({ observerCameraInvert: !s.observerCameraInvert });
    if (id === 'controlCamera') return this.setState({ controlCameraInvert: !s.controlCameraInvert });
    if (id === 'gyroTurning') return this.setState({ gyroTurning: !s.gyroTurning });
    if (id === 'findGyro') return this.findGyro();
    if (CAMERA_TOGGLES.includes(id)) return this.setState({ [id]: !s[id] });
    if (id === 'calibrate') return this.openCameraPanel();
    if (id === 'ao') {
      const on = !s.ambientOcclusion;
      this.world.materials.uniforms.uAO.value = on ? 1 : 0;
      return this.setState({ ambientOcclusion: on });
    }
    if (id === 'refraction') {
      const on = !s.refraction;
      this.world.materials.setRefraction(on);
      return this.setState({ refraction: on });
    }
    if (id === 'rain') return this.setState({ rain: !s.rain });
    if (id === 'creative') return this.setCreative(!s.creative);
    if (id === 'fog') return this.setFog(!s.fog);
    if (id === 'showHealth') return this.setShowHealth(!s.showHealth);
    if (id === 'antialias') return this.setState({ antialias: !s.antialias });
    if (id === 'vsync') {
      this.setState({ vsync: !s.vsync });
      return this._applyVSync();
    }
    if (id === 'debug') return this.toggleDebug();
    if (id === 'rendering') {
      this.world.setSmoothRendering(!s.smoothRendering); // Smooth: clusters drawn as merged, smoothed bodies
      return this.setState({ smoothRendering: !s.smoothRendering });
    }
    if (id === 'back') return this.setState({ menu: 'main', page: 0, section: 'file' }); // Load / Save: back to Options → File
    if (id === 'prev') return this.setState({ page: Math.max(0, s.page - 1) });
    if (id === 'next') {
      const pages = Math.ceil((s.saves?.length || 0) / PAGE_SIZE);
      return this.setState({ page: Math.min(pages - 1, s.page + 1) });
    }
    if (id === 'savenew') return this.saveAs(arg);
    if (id.startsWith('save:')) return this.saveAs(id.slice(5));
    if (id.startsWith('load:')) return this.loadFile(id.slice(5));
  }

  /** Closes the open Options section, focusing its button again. */
  _closeSection() {
    const { section } = this.state;
    if (!section) return;
    this.setState({ section: null, menuFocus: this.state.menuFocus ? section : null });
    playTick();
  }

  /** Closes the open menu dropdown, focusing its button again. */
  _closeDropdown() {
    const { dropdown } = this.state;
    if (!dropdown) return;
    this.setState({ dropdown: null, menuFocus: this.state.menuFocus ? dropdown : null });
    playTick();
  }

  /** Options → Display → Materials: 'solid', 'simple' or 'procedural' (recompiles the block shaders). */
  _setMaterials(level) {
    if (!MATERIALS.includes(level)) return;
    this.world.materials.setMaterials(level);
    this.setState({ materials: level });
  }

  /** Options → Display → Background: 'solid', 'skybox' or 'passthrough'. */
  /** Options → Display → Theme: the menus' colours (theme.js). */
  setTheme(next) {
    if (!THEMES.includes(next)) return;
    this.setState({ theme: next });
    applyTheme(next);
  }

  _setBackground(next) {
    if (!BACKGROUNDS.includes(next)) return;
    const s = this.state;
    this.setState({ background: next });
    if (s.inXR && !s.handheld && next === 'passthrough' && this._xrMode !== 'immersive-ar') {
      this.toast('This XR session can’t show passthrough (it was started as VR)');
    }
    this._applyBackground();
  }

  // ---------------------------------------------------------------- XR
  /** In an XR view: a WebXR session, or the handheld motion-sensor view. */
  get _immersive() {
    return this.renderer.xr.isPresenting || this.state.handheld;
  }

  /** Hands-free XR: no controllers (a phone, a headset used with its hands), so the gaze points and clicks. */
  _gazeMode() {
    return this._immersive && !this.hands.left && !this.hands.right;
  }

  /**
   * XR: Phone AR draws the page's own menus and HUD in front of the view, as outside XR, instead
   * of the in-world panels: the handheld view is the page anyway, and a WebXR session shows the
   * page over it through its DOM overlay (when the browser grants one). Phone Viewer's two eyes
   * keep the in-world panels.
   */
  screenUI(s = this.state) {
    return s.inXR && s.phone && !s.phoneStereo && (s.handheld || s.domOverlay);
  }

  /** The element holding the page's UI (and the canvas): the WebXR DOM overlay's root. */
  get _uiRoot() {
    return this.container.parentElement;
  }

  /** A WebXR DOM overlay on or off. While on, the canvas is hidden: the session draws the view behind the overlay. */
  _setDomOverlay(on) {
    this._uiRoot?.classList.toggle('xr-dom-overlay', on);
    if (this.state.domOverlay !== on) this.setState({ domOverlay: on });
  }

  /**
   * Options → Display → View Mode (see menu.js): the windowed views switch at once; the XR views
   * start a session (only from a click, as browsers require), and Phone AR / Phone Viewer switch
   * live inside one.
   */
  selectView(next) {
    const s = this.state;
    if (XR_VIEWS.includes(next)) {
      const stereo = next === 'phoneViewer';
      if (s.inXR) return this._setPhoneStereo(stereo);
      // if the session fails to start, the next press carries on from Normal
      this.setState({ screenView: 'normal', phoneStereo: stereo });
      return this.enterXR();
    }
    if (s.inXR) this.exitXR();
    this.setState({ screenView: next, windowView: next });
    this._saveOptions(); // (a refresh comes back to it)
  }

  /** The View panel's button: into XR: HMD Stereo from the window's views, or back to Normal from XR. */
  toggleHmd() {
    playTick();
    if (this.state.inXR) this.selectView('normal');
    else this.selectView('hmd');
  }

  /**
   * Into XR, straight from the click. Phones: an AR session (ARCore tracking) drawn as one view
   * or, for a viewer, two lens-corrected eyes; without WebXR AR, the handheld motion-sensor view.
   * Otherwise (XR: HMD Stereo) an immersive-ar session where the browser offers it (Quest
   * Browser), so every Background, Passthrough included, works and can be switched live; else VR
   * (PC browsers driving a headset over Link).
   */
  async enterXR({ quiet = false } = {}) {
    const { xrAR, xrVR, phone } = this.state;
    if (this.state.inXR) return;
    if (phone && !xrAR) return this._enterHandheld();
    const mode = xrAR ? 'immersive-ar' : xrVR ? 'immersive-vr' : null;
    if (!mode) return;
    if (this.state.background === 'passthrough' && mode !== 'immersive-ar') {
      this.toast('Passthrough isn’t available in this browser — open the game in the Quest Browser for passthrough');
    }
    unlockAudio();
    this._endCreatureView(); // the headset is the camera in XR
    try {
      const session = await navigator.xr.requestSession(
        mode,
        phone
          ? { ...PHONE_AR_SESSION_INIT, domOverlay: { root: this._uiRoot } }
          : { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] },
      );
      this._straighten();
      this._savedView = { pos: this.camera.position.clone(), target: this.controls.target.clone(), up: this.camera.up.clone() };
      this.renderer.xr.setReferenceSpaceType('local-floor');
      this.renderer.xr.setFramebufferScaleFactor(this.state.xrResolution); // (Options → Display → XR Resolution)
      await this.renderer.xr.setSession(session);
      this.setState({ xrResolutionActive: this.state.xrResolution });
      this._applyXRViewportScale();
      session.addEventListener('end', () => this._leaveImmersive());
      this._xrMode = mode;
      if (session.domOverlayState) this._setDomOverlay(true);
      if (phone && this.state.phoneStereo) this.phoneStereo.enable();
      this._beginImmersive();
      this._trapBackButton();
    } catch (e) {
      console.error(e);
      if (!quiet) this.toast(`Could not start XR: ${e.message || e}`, 'error');
    }
  }

  /**
   * The Quest Browser turns the left controller's Menu (≡) button into the browser's Back, so a
   * history entry pushed on entering XR catches it: Back pops the entry, and that leaves XR.
   */
  _trapBackButton() {
    if (!history.state?.gridGameXR) history.pushState({ gridGameXR: true }, ''); // (an XR Resolution restart keeps its entry)
    this._onPopState = () => {
      this._releaseBackButton(false); // Back already took the entry
      this.exitXR();
    };
    window.addEventListener('popstate', this._onPopState);
  }

  /** Drops the Back trap; leaving XR some other way also removes the entry it pushed. */
  _releaseBackButton(popEntry = true) {
    if (!this._onPopState) return;
    window.removeEventListener('popstate', this._onPopState);
    this._onPopState = null;
    if (popEntry && history.state?.gridGameXR) history.back();
  }

  /**
   * XR Resolution let go at a value other than the session's: the session ends and a new one
   * starts at once at the new framebuffer size (still from the trigger's release, if the browser
   * counts it as a click). The build stays where it was, and Options opens again where it was.
   * If the browser won't start the new session without a fresh click, the next click (or key)
   * anywhere on the page goes back in, the same way.
   */
  async _restartXR() {
    const s = this.state, session = this.renderer.xr.getSession();
    if (!session || s.handheld || this._restartingXR || s.xrResolution === s.xrResolutionActive) return;
    this._restartingXR = true;
    const r = this.worldRoot;
    const back = {
      pose: { pos: r.position.clone(), quat: r.quaternion.clone(), scale: r.scale.x },
      menu: { menu: s.menu, page: s.page, dropdown: s.dropdown },
    };
    try {
      const ended = new Promise((res) => session.addEventListener('end', res, { once: true }));
      session.end();
      await ended;
      await this.enterXR({ quiet: true });
    } finally {
      this._restartingXR = false;
    }
    if (this.state.inXR) return this._resumeXR(back);
    if (history.state?.gridGameXR) history.back(); // (the Back trap's entry, kept for the new session)
    this.toast('XR Resolution changed: click anywhere to go back into XR');
    this._armXRReentry(back);
  }

  /** The next click or key anywhere re-enters XR as `back` left it (that click does nothing else). */
  _armXRReentry(back) {
    const go = (e) => {
      window.removeEventListener('click', go, true);
      window.removeEventListener('keydown', go, true);
      if (this.state.inXR) return;
      e.preventDefault();
      e.stopPropagation();
      this.enterXR().then(() => this.state.inXR && this._resumeXR(back));
    };
    window.addEventListener('click', go, true);
    window.addEventListener('keydown', go, true);
  }

  /** A restarted session: the build where it was, and the menu open where it was. */
  _resumeXR({ pose, menu }) {
    const r = this.worldRoot;
    this._needsXRPlacement = false;
    r.position.copy(pose.pos);
    r.quaternion.copy(pose.quat);
    r.scale.setScalar(pose.scale);
    this.setState({ paused: true, ...menu });
  }

  /** Out of XR (the session's end, or leaving the handheld view, tidies up: _leaveImmersive). */
  exitXR() {
    if (this.state.handheld) return this._exitHandheld();
    this.renderer.xr.getSession()?.end();
  }

  /** Phone AR <-> Phone Viewer, live. */
  _setPhoneStereo(stereo) {
    this.setState({ phoneStereo: stereo });
    if (this.state.handheld) {
      this.cardboard.split = stereo;
      // stereo wants landscape; mono can be held either way
      if (stereo) screen.orientation?.lock?.('landscape').catch(() => {});
      else screen.orientation?.unlock?.();
    } else if (this.renderer.xr.isPresenting && this.state.phone) {
      if (stereo) this.phoneStereo.enable();
      else this.phoneStereo.disable();
    }
    this._applyBackground();
  }

  /** The handheld view: the camera follows the motion sensors (no walking), one view or two eyes. */
  _enterHandheld() {
    const stereo = this.state.phoneStereo;
    // permission, fullscreen and the orientation lock all need this click: before anything async
    enterCardboard({ landscape: stereo }).then((sensors) => {
      if (!sensors) this.toast('Motion sensor access was denied: the view won’t follow the phone', 'error');
    });
    unlockAudio();
    this._endCreatureView();
    this._straighten();
    this._savedView = { pos: this.camera.position.clone(), target: this.controls.target.clone(), up: this.camera.up.clone() };
    this._xrMode = null;
    this.cameraFeed.failed = false; // try the camera again
    this.cardboard.start(stereo);
    this.setState({ handheld: true });
    this._beginImmersive();
    // leaving fullscreen (back gesture, Esc) also leaves the handheld view
    this._onFullscreenChange = () => {
      if (!document.fullscreenElement) this._exitHandheld();
    };
    document.addEventListener('fullscreenchange', this._onFullscreenChange);
  }

  _exitHandheld() {
    if (!this.state.handheld) return;
    document.removeEventListener('fullscreenchange', this._onFullscreenChange);
    exitCardboard();
    this.cardboard.stop();
    this.cameraFeed.stop();
    this._leaveImmersive();
  }

  /** What every XR view starts with. */
  _beginImmersive() {
    this._xrFrames = 0;
    this._needsXRPlacement = true;
    // each session, the panels start docked where they belong
    for (const e of Object.values(this._panels)) Object.assign(e, { dock: e.home, on: null, fly: null });
    this._panelGrabs = { left: null, right: null };
    this._gripTaps = { left: null, right: null };
    this._gazeDockAnchor = null;
    this.gazeDwell.reset();
    this.controls.enabled = false;
    if (this.state.editing) this.resume();
    this.setState({ inXR: true, screen: 'playing', menu: 'main' });
    this._applyBackground();
  }

  _leaveImmersive() {
    this._xrPov = this._xrZoom = null;
    for (const [hand, h] of [...this.heldBodies.held]) this._putHeld(hand, h.at); // (carried creatures go back where they were last held)
    this.heldBodies.update(() => null);
    this._releaseBackButton(!this._restartingXR); // (a restart keeps the entry: popping it now could land on the new session's)
    this._setDomOverlay(false);
    this.phoneStereo.disable();
    this._xrMode = null;
    this.setState({ xrResolutionActive: null });
    this._applyXRViewportScale();
    this._panelGrabs = { left: null, right: null };
    this._endResize();
    this._uiPress = null;
    for (const e of Object.values(this._panels)) {
      e.panel.mesh.visible = false;
      this.scene.add(e.panel.mesh);
    }
    this.reticle.group.visible = false;
    this.headerPlaque.hide();
    this.worldRoot.position.set(0, 0, 0);
    this.worldRoot.quaternion.identity();
    this.worldRoot.scale.setScalar(CM);
    this.rayDot.visible = false;
    this._grab = null;
    if (this._savedView) {
      this.camera.position.copy(this._savedView.pos);
      this.camera.quaternion.identity();
      this.camera.up.copy(this._savedView.up);
      this._camSafe = null;
      this.controls.target.copy(this._savedView.target);
      this.camera.lookAt(this.controls.target);
    }
    this.controls.enabled = true;
    this.controls.update();
    this._onResize();
    this.setState({ inXR: false, handheld: false, paused: true, menu: 'main' });
    this._applyBackground();
  }

  /**
   * A tap on the phone screen, a pinch (hand tracking) or a viewer's button, in hands-free XR:
   * clicks what the gaze is on (no need to wait for the stare), or uses the tool there.
   */
  _onGazeTap() {
    if (this._gazeHit) this.gazeDwell.markSpent(this._gazeHit);
    this._activateGaze();
  }

  /** The handheld view's tap (anywhere on the screen): see _onGazeTap. */
  gazeTap() {
    if (this.state.handheld) this._onGazeTap();
  }

  /** Clicks what the gaze is on: a menu button or slider position, the Menu button, a tool slot, a tablet control. */
  _activateGaze() {
    if (this._menuHover) {
      const value = this.menuPanel.sliderValueAt(this._menuHoverUV, this._menuHover);
      if (value != null) return this._setSlider(this._menuHover, value);
    }
    this._onRightTrigger(true);
  }

  /**
   * Hands-free XR: the gaze dock (the panels stand in it side by side: see _layoutPanels)
   * floats ahead of the head and swings round to the front once the head turns or moves well
   * away from it.
   */
  _updateGazeDock(dt) {
    if (!this._gazeMode()) return;
    const dock = this.gazeDock;
    const { pos, dir } = this._headPose();
    const yaw = Math.atan2(-dir.x, -dir.z);
    const turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)); // signed, -π…π
    const anchor = this._gazeDockAnchor;
    if (!anchor) this._gazeDockShown = { pos: pos.clone(), yaw }; // first frame: no easing in
    if (!anchor || Math.abs(turn(yaw, anchor.yaw)) > GAZE_DOCK_TURN || anchor.pos.distanceTo(pos) > GAZE_DOCK_MOVE) {
      this._gazeDockAnchor = { pos: pos.clone(), yaw };
    }
    // ease toward the anchor
    const target = this._gazeDockAnchor, shown = this._gazeDockShown;
    const k = 1 - Math.exp(-dt * 4);
    shown.pos.lerp(target.pos, k);
    shown.yaw += turn(target.yaw, shown.yaw) * k;
    dock.position.set(-Math.sin(shown.yaw), 0, -Math.cos(shown.yaw)).multiplyScalar(GAZE_DOCK_DISTANCE).add(shown.pos);
    dock.position.y -= GAZE_DOCK_DROP;
    dock.lookAt(shown.pos); // panels face +z: toward the eyes, tilted up to them
  }

  // ---------------------------------------------------------------- XR debug tablet

  /** The menu panel pointed at that a thumbstick scrolls (Options, Performance, Debug), else null. */
  get _scrollPanel() {
    if (this._menuPanelHover) return this.menuPanel;
    if (this._perfHover && this.perfTablet.isOpen) return this.perfTablet;
    return this._tabletHover && this.debugTablet.isOpen ? this.debugTablet : null;
  }

  /** The trigger on a debug tablet control (see SidePanel.hitTest). */
  _tabletAction(id) {
    playTick();
    if (id.startsWith('section:')) debugSections.toggle(id.slice(8));
  }

  /**
   * While a trigger drags a panel's resize handle: that corner follows where the controller's ray
   * meets the panel's plane. Free, it's the bottom-right corner (the top left stays put); docked,
   * the top right (it stands on its bottom edge, its left edge in place).
   */
  _updateResize() {
    const key = this._resizing;
    if (!key) return;
    const { panel } = this._panels[key], m = panel.mesh;
    if (!m.visible || !panel.isOpen || !this._setRayFromController(this._uiPress ?? 'right')) return this._endResize();
    m.updateMatrixWorld();
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(m.matrixWorld);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, m.getWorldPosition(new THREE.Vector3()));
    const hit = this.raycaster.ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return;
    const local = m.worldToLocal(hit); // metres, centred on the plane (at scale 1)
    const b = panel.boxMetres();
    panel.resizeBox(local.x - b.left, panel.corner === 'tr' ? local.y - b.bottom : b.top - local.y);
  }

  /** The resize drag is over: remember the panel's size. */
  _endResize() {
    const key = this._resizing;
    if (!key) return;
    this._resizing = null;
    try {
      localStorage.setItem(`xrPanelSize.${key}`, JSON.stringify(this._panels[key].panel.size));
    } catch {}
  }

  // ---------------------------------------------------------------- XR panels (docking)

  /** 'left' or 'right': the hand of controller `slot`, or null. */
  _handOf(slot) {
    return this.hands.left === slot ? 'left' : this.hands.right === slot ? 'right' : null;
  }

  /**
   * Puts each XR panel where it belongs this frame: docked panels stand side by side on their
   * controller (stacked: XR_DOCK_STACK), or on the other one when theirs
   * is missing, or in the gaze dock without controllers; free ones stay where they are in the
   * room; a held one follows its hand (_updatePanelGrabs).
   */
  _layoutPanels() {
    const gaze = this._gazeMode();
    // Options → Accessibility → Text Size: the panels are that much bigger (free ones grow or shrink in place)
    const text = this.state.textSize;
    if (this._panelText && this._panelText !== text) {
      for (const e of Object.values(this._panels)) if (!e.dock) e.panel.mesh.scale.multiplyScalar(text / this._panelText);
    }
    this._panelText = text;
    const rows = { left: [], right: [], gaze: [] };
    for (const key of XR_PANEL_ORDER) {
      const e = this._panels[key], m = e.panel.mesh;
      // its resize handle: free, bottom right; docked (standing on its bottom edge), top right; none in the gaze dock
      e.panel.corner = gaze ? null : e.dock ? 'tr' : 'br';
      if (this._panelGrabs.left?.key === key || this._panelGrabs.right?.key === key) {
        e.panel.corner = 'br';
        continue;
      }
      if (!e.dock) {
        e.on = null;
        if (m.parent !== this.scene) this.scene.attach(m);
        continue;
      }
      const other = e.dock === 'left' ? 'right' : 'left';
      e.on = gaze ? 'gaze' : this.hands[e.dock] ? e.dock : this.hands[other] ? other : 'gaze';
      if (m.visible) rows[e.on].push(e);
    }
    const below = (e) => -XR_DOCK_STACK.indexOf(Object.keys(this._panels).find((k) => this._panels[k] === e)); // (bottom first)
    for (const hand of ['left', 'right']) if (rows[hand].length) this._layoutRow(rows[hand].sort((a, b) => below(a) - below(b)), this.hands[hand].ctrl, false, hand);
    if (rows.gaze.length) this._layoutRow(rows.gaze, this.gazeDock, true);
  }

  /**
   * Panels `entries` side by side in `parent`, left to right, standing on their bottom edges:
   * on a controller, the first one's toggle button over it, tilted back (DOCK_ANCHOR, DOCK_TURN); in the
   * gaze dock (`centred`), the row centred and upright. Those are the left hand's; on
   * the right (`hand`) they're mirrored (offset X, yaw and roll reversed).
   */
  _layoutRow(entries, parent, centred, hand) {
    const boxes = entries.map((e) => e.panel.boxMetres());
    const text = this.state.textSize; // (Options → Accessibility → Text Size)
    const gap = PANEL_DOCK_GAP;
    if (!centred) {
      const mirror = hand === 'right' ? -1 : 1;
      _dockAnchor.set(mirror * DOCK_ANCHOR.x, DOCK_ANCHOR.y, DOCK_ANCHOR.z);
      _dockTurn.setFromEuler(_dockEuler.set(DOCK_TURN.tilt, mirror * DOCK_TURN.yaw, mirror * DOCK_TURN.roll));
    }
    const scales = entries.map((e) => text * (centred ? e.gazeScale * (e === this._panels.options && this.state.phone ? PHONE_MENU_SCALE : 1) : e.panel.dockScale));
    const widths = boxes.map((b, i) => (b.right - b.left) * scales[i]);
    // in the gaze dock side by side, centred; on a controller stacked upward, left edges in line,
    // the first one's toggle button over the controller
    let x = centred ? -(widths.reduce((a, w) => a + w, 0) + gap * (entries.length - 1)) / 2 : -(boxes[0].button - boxes[0].left) * scales[0];
    let y = 0;
    entries.forEach((e, i) => {
      const m = e.panel.mesh, b = boxes[i], sc = scales[i];
      if (m.parent !== parent) parent.add(m);
      m.position.set(x - b.left * sc, y - b.bottom * sc, i * 0.0005); // (each a hair in front of the last: no z-fighting where they meet)
      if (centred) m.quaternion.identity();
      else {
        m.quaternion.copy(_dockTurn);
        m.position.applyQuaternion(_dockTurn).add(_dockAnchor);
      }
      m.scale.setScalar(sc);
      if (e.fly) this._flyPanel(e, parent);
      if (centred) x += widths[i] + gap;
      else y += (b.top - b.bottom) * sc + gap;
    });
  }

  /**
   * Panel `e` flying to its dock (a triple tap: e.fly, its world pose when it set off): drawn
   * between there and its place in `parent` (just set), eased, until PANEL_FLY_S is up.
   */
  _flyPanel(e, parent) {
    const f = e.fly, m = e.panel.mesh;
    const t = Math.min(1, (performance.now() / 1000 - f.t0) / PANEL_FLY_S);
    if (t >= 1) return void (e.fly = null);
    const k = THREE.MathUtils.smootherstep(t, 0, 1);
    parent.updateWorldMatrix(true, false);
    m.updateMatrix();
    const to = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: new THREE.Vector3() };
    new THREE.Matrix4().multiplyMatrices(parent.matrixWorld, m.matrix).decompose(to.pos, to.quat, to.scale);
    const world = new THREE.Matrix4().compose(
      f.pos.clone().lerp(to.pos, k), f.quat.clone().slerp(to.quat, k), f.scale.clone().lerp(to.scale, k),
    );
    new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(world).decompose(m.position, m.quaternion, m.scale);
  }

  /**
   * The panel controller `slot` (of `hand`) touches (its grip within PANEL_TOUCH_REACH of the
   * panel's face) or else points at, not counting those docked on it: { key, point } or null.
   */
  _panelAt(hand, slot) {
    const shown = XR_PANEL_ORDER.filter((key) => this._panels[key].panel.mesh.visible && this._panels[key].on !== hand);
    const pos = this._gripPos(slot);
    for (const key of shown) {
      const { panel } = this._panels[key], m = panel.mesh;
      m.updateWorldMatrix(true, false);
      const local = m.worldToLocal(pos.clone());
      const r = PANEL_TOUCH_REACH / m.getWorldScale(new THREE.Vector3()).x;
      const b = panel.boxMetres();
      if (Math.abs(local.z) < r && local.x > b.left - r && local.x < b.right + r && local.y > b.bottom - r && local.y < b.top + r) return { key, point: pos };
    }
    slot.ctrl.updateMatrixWorld();
    _panelRay.set(new THREE.Vector3().setFromMatrixPosition(slot.ctrl.matrixWorld), new THREE.Vector3(0, 0, -1).transformDirection(slot.ctrl.matrixWorld));
    _panelRay.far = 3;
    const meshes = shown.map((key) => this._panels[key].panel.mesh);
    for (const hit of _panelRay.intersectObjects(meshes, false)) {
      const key = shown[meshes.indexOf(hit.object)];
      if (this._panels[key].panel.inBox(hit.uv)) return { key, point: hit.point };
    }
    return null;
  }

  /**
   * A grip pressed (as in xr-music-threejs). Soon after a short tap of it, a double tap: it
   * docks the panel it touches or points at on this controller, or, at no panel, lets go of
   * the panels docked on this controller, leaving them where they are; it takes nothing. A
   * third tap soon after: every undocked panel docks on this controller (_dockAllByTripleTap).
   * Otherwise, touching or pointing at a panel, it takes that (see _takePanel). Returns whether
   * the grip is the panels' (else it moves the build).
   */
  _gripPanelStart(slot) {
    const hand = this._handOf(slot);
    if (!hand) return false;
    const now = performance.now() / 1000;
    const tap = (this._gripTaps[hand] ??= { pressedAt: -1, tappedAt: -Infinity, count: 0 });
    tap.count = now - tap.tappedAt < GRIP_DOUBLE_TAP_S ? tap.count + 1 : 1; // (this press: the count-th tap in a row)
    tap.tappedAt = -Infinity;
    tap.pressedAt = now;
    if (tap.count >= 3) {
      this._dockAllByTripleTap(hand);
      return true;
    }
    const at = this._panelAt(hand, slot);
    if (tap.count === 2) {
      this._dockByDoubleTap(hand, at?.key ?? null);
      return true;
    }
    if (!at) return false;
    this._takePanel(hand, slot, at);
    return true;
  }

  /** A grip let go: a held panel let go near the other controller docks there; anywhere else it stays put. */
  _gripPanelEnd(slot) {
    const hand = this._handOf(slot);
    if (!hand) return;
    const now = performance.now() / 1000, tap = this._gripTaps[hand];
    if (tap) tap.tappedAt = tap.count < 3 && now - tap.pressedAt <= GRIP_TAP_S ? now : -Infinity; // (a short press: a tap, unless it ended a triple)
    const g = this._panelGrabs[hand];
    if (!g) return;
    this._panelGrabs[hand] = null;
    const e = this._panels[g.key];
    const zone = this._dockZone(hand, e);
    if (!zone) return;
    e.dock = zone;
    playSfx('attach');
    this._pulse(...PANEL_PULSE.dock, zone);
  }

  /**
   * `hand`'s grip takes panel `at.key` (off its dock, if it was docked, with a click): held
   * rigidly, easing to its free size about the point it was taken by.
   */
  _takePanel(hand, slot, at) {
    const e = this._panels[at.key], m = e.panel.mesh;
    if (e.on) {
      playSfx('detach');
      this._pulse(...PANEL_PULSE.detach, hand);
    } else this._pulse(...PANEL_PULSE.grab, hand);
    e.dock = null;
    e.on = null;
    e.fly = null; // (caught in flight)
    for (const h of ['left', 'right']) if (this._panelGrabs[h]?.key === at.key) this._panelGrabs[h] = null; // (the other hand lets go)
    this.scene.attach(m); // (keeping where it is)
    slot.grip.updateMatrixWorld();
    m.updateMatrixWorld();
    const gripInverse = slot.grip.matrixWorld.clone().invert();
    this._panelGrabs[hand] = {
      key: at.key,
      slot,
      offset: gripInverse.clone().multiply(m.matrixWorld),
      point: at.point.clone().applyMatrix4(gripInverse),
      size: 1,
      grow: (e.panel.dockScale * this.state.textSize) / m.scale.x, // (taken off a dock or from the gaze dock: the size it has docked)
      zone: null,
    };
  }

  /**
   * A triple tap of `hand`'s grip: every panel not docked (free in the room, or held) docks on
   * this controller, flying there from where it is (_flyPanel).
   */
  _dockAllByTripleTap(hand) {
    const free = Object.entries(this._panels).filter(([, e]) => !e.dock);
    if (!free.length) return;
    const now = performance.now() / 1000;
    for (const [key, e] of free) {
      for (const h of ['left', 'right']) if (this._panelGrabs[h]?.key === key) this._panelGrabs[h] = null;
      const m = e.panel.mesh;
      m.updateWorldMatrix(true, false);
      const fly = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: new THREE.Vector3(), t0: now };
      m.matrixWorld.decompose(fly.pos, fly.quat, fly.scale);
      Object.assign(e, { dock: hand, fly });
    }
    playSfx('attach');
    this._pulse(...PANEL_PULSE.dock, hand);
  }

  /** A double tap of `hand`'s grip: see _gripPanelStart. */
  _dockByDoubleTap(hand, key) {
    if (key) {
      for (const h of ['left', 'right']) if (this._panelGrabs[h]?.key === key) this._panelGrabs[h] = null;
      this._panels[key].dock = hand;
      playSfx('attach');
      this._pulse(...PANEL_PULSE.dock, hand);
      return;
    }
    const mine = Object.values(this._panels).filter((e) => e.on === hand);
    if (!mine.length) return;
    for (const e of mine) {
      Object.assign(e, { dock: null, on: null, fly: null });
      this.scene.attach(e.panel.mesh);
    }
    playSfx('detach');
    this._pulse(...PANEL_PULSE.detach, hand);
  }

  /** The other controller, when it's within PANEL_DOCK_REACH of panel `e` (held in `hand`): where letting go docks it; else null. */
  _dockZone(hand, e) {
    const other = hand === 'left' ? 'right' : 'left';
    const slot = this.hands[other];
    if (!slot) return null;
    const m = e.panel.mesh, b = e.panel.boxMetres();
    m.updateWorldMatrix(true, false);
    const at = this._gripPos(slot);
    // the nearest point of the visible panel
    const local = m.worldToLocal(at.clone());
    local.set(THREE.MathUtils.clamp(local.x, b.left, b.right), THREE.MathUtils.clamp(local.y, b.bottom, b.top), 0);
    return m.localToWorld(local).distanceTo(at) < PANEL_DOCK_REACH ? other : null;
  }

  /**
   * `hand`'s thumbstick (`x`: right, `y`: down positive) on what its grip holds: a panel, a
   * carried creature, or the build (that grip alone, or both). Up pushes it away along the
   * controller's ray, down reels it in, faster the further off it is (PUSH_RATE, PUSH_MIN_M);
   * the build only when one grip holds it. Left / right turns the build (a carried creature with
   * it) about the ray, as if the ray were an axle (_rollBuild). Returns whether the grip holds
   * anything (its stick is then this, nothing else).
   */
  _pushHeld(hand, x, y, dt) {
    const slot = this.hands[hand];
    const panel = this._panelGrabs[hand], body = this.heldBodies.held.get(hand);
    const gripping = !!this._grab?.hands.includes(slot);
    if (!slot || (!panel && !body && !gripping)) return false;
    if (!dt) return true;
    slot.ctrl.updateMatrixWorld();
    const dir = new THREE.Vector3(0, 0, -1).transformDirection(slot.ctrl.matrixWorld); // (world, unit)
    if (x) this._rollBuild(new THREE.Vector3().setFromMatrixPosition(slot.ctrl.matrixWorld), dir, x * ROLL_RATE * dt); // (right: clockwise, as you look along the ray)
    const build = gripping && this._grab.hands.length === 1 ? this._grab : null; // (after the turn: it may have started the grab again)
    if (!y || (!panel && !body && !build)) return true;
    const step = (dist, nearest) => Math.max(-y * PUSH_RATE * Math.max(dist, PUSH_MIN_M) * dt, nearest - dist); // m along the ray
    if (panel) {
      // (in the grip's space: the panel's pose there, and the point it's held by, both shift)
      const u = dir.multiplyScalar(step(panel.point.length(), PANEL_REEL_MIN_M)).applyQuaternion(slot.grip.getWorldQuaternion(new THREE.Quaternion()).invert());
      panel.offset.premultiply(new THREE.Matrix4().makeTranslation(u.x, u.y, u.z));
      panel.point.add(u);
    } else if (body) {
      // (in the build's cm: every block's place from the hand)
      const scale = this.worldRoot.scale.x;
      const u = dir.multiplyScalar(step(body.offsets[0].length() * scale, 0) / scale).applyQuaternion(this.worldRoot.getWorldQuaternion(new THREE.Quaternion()).invert());
      for (const o of body.offsets) o.add(u);
    } else {
      build.pos.addScaledVector(dir, step(this._gripPos(slot).distanceTo(this.worldRoot.position), 0)); // (from its origin)
    }
    return true;
  }

  /**
   * Turns the build by `angle` (rad) about the line through `origin` along `axis` (world, unit).
   * A grab in progress (_grab) starts again from the turned pose, so the hands keep holding it.
   */
  _rollBuild(origin, axis, angle) {
    const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    const r = this.worldRoot;
    r.position.sub(origin).applyQuaternion(q).add(origin);
    r.quaternion.premultiply(q);
    if (this._grab) this._beginGrab(); // (the hands hold it again from here: _updateGrab carries on from this pose)
  }

  /** Held panels keep their pose in the hand, easing to their free size; a tick as one comes within reach of a dock. */
  _updatePanelGrabs(dt) {
    for (const hand of ['left', 'right']) {
      const g = this._panelGrabs[hand];
      if (!g) continue;
      const e = this._panels[g.key], m = e.panel.mesh;
      if (!m.visible) {
        this._panelGrabs[hand] = null;
        continue;
      }
      g.size += (g.grow - g.size) * (1 - Math.exp(-PANEL_GROW_RATE * Math.min(dt, 0.1)));
      const { x, y, z } = g.point;
      _panelOffset.makeTranslation(x, y, z).multiply(_panelStep.makeScale(g.size, g.size, g.size));
      _panelOffset.multiply(_panelStep.makeTranslation(-x, -y, -z)).multiply(g.offset);
      g.slot.grip.updateMatrixWorld();
      _panelWorld.multiplyMatrices(g.slot.grip.matrixWorld, _panelOffset).decompose(m.position, m.quaternion, m.scale);
      m.updateMatrixWorld();
      const zone = this._dockZone(hand, e);
      if (zone && zone !== g.zone) this._pulse(...PANEL_PULSE.zone, zone);
      g.zone = zone;
    }
  }

  // ---------------------------------------------------------------- XR grab (grips)
  _gripPos(slot) {
    return slot.grip.getWorldPosition(new THREE.Vector3());
  }

  /** Where `slot`'s touch ball's centre is in the scene (m): TOUCH_BALL_GAP plus the cell's reach in front of the controller, along its ray. */
  _touchBallPos(slot, out = new THREE.Vector3()) {
    this.worldRoot.updateWorldMatrix(true, false);
    slot.ctrl.updateMatrixWorld();
    const r = this._touchBallGeo.boundingSphere.radius * this.worldRoot.scale.x; // (cm -> m at the build's scale)
    return out.set(0, 0, -(TOUCH_BALL_GAP + r)).applyMatrix4(slot.ctrl.matrixWorld);
  }

  /** Where `slot`'s touch ball is in the build (the World's cm): what it takes hold of things by, and carries creatures at. */
  _gripCm(slot) {
    return this.worldRoot.worldToLocal(this._touchBallPos(slot));
  }

  /**
   * The block `slot`'s touch ball is on: the nearest whose cell it overlaps (centres closer
   * than a neighbour's), only creatures' blocks with `creaturesOnly`; null if none. Hidden Fog
   * (Options → Fog off) isn't there to touch.
   */
  _blockTouched(slot, creaturesOnly = false) {
    const p = this._gripCm(slot);
    fromCm(p.x, p.y, p.z, p); // (lattice units)
    const reach = Math.min(...NEIGHBOR_DIRS.map(([x, y, z]) => Math.sqrt(cmDist2(x, y, z)))); // (cm)
    let best = null, bestD = reach;
    const cx = Math.round(p.x), cy = Math.round(p.y), cz = Math.round(p.z);
    for (let x = cx - 2; x <= cx + 2; x++) {
      for (let y = cy - 2; y <= cy + 2; y++) {
        for (let z = cz - 2; z <= cz + 2; z++) {
          const b = isValidCell(x, y, z) && this.world.get(x, y, z);
          const d = b && Math.sqrt(cmDist2(x - p.x, y - p.y, z - p.z));
          if (!b || d >= bestD || (creaturesOnly && !this._creatureOf(b)) || (!this.state.fog && b.type === BLOCK.FOG)) continue;
          best = b;
          bestD = d;
        }
      }
    }
    return best;
  }

  /** The creature `slot`'s touch ball is on, or null. */
  _creatureTouched(slot) {
    return this._creatureOf(this._blockTouched(slot, true));
  }

  /** The block `hand`'s grip would hold the build by: the one its touch ball is on, else the one its ray points at. Null if none. */
  _blockAtHand(hand, slot) {
    const touched = this._blockTouched(slot);
    if (touched) return touched;
    if (!this._setRayFromController(hand)) return null;
    this.raycaster.far = XR_RAY_LENGTH;
    return this._pick()?.block ?? null; // (the pointer's ray is set again next frame)
  }

  /**
   * The creature `hand`'s grip would pick up: the one its touch ball is on, else the one its
   * ray points at. Null if none.
   */
  _creatureAtHand(hand, slot) {
    const touched = this._creatureTouched(slot);
    if (touched) return touched;
    if (!this._setRayFromController(hand)) return null;
    this.raycaster.far = XR_RAY_LENGTH;
    return this._creatureOf(this._pick()?.block); // (the pointer's ray is set again next frame)
  }

  /**
   * XR: a grip on a creature (touching it, or pointing at it) takes it out of the grid
   * (World.takeBody) to be carried in that hand, with the Select tool's sound; it's out of the
   * selection, and the game goes on without it. Returns whether it took one.
   */
  _grabCreature(slot) {
    const hand = this._handOf(slot);
    if (!hand || this.state.screen !== 'playing' || this.heldBodies.held.has(hand)) return false;
    const creature = this._creatureAtHand(hand, slot);
    if (!creature) return false;
    const body = this.world.clusterOf(creature); // head .. tail
    const at = this._gripCm(slot), now = this.world.time;
    const offsets = body.map((b) => this.world.renderedPosition(b, now, new THREE.Vector3()).sub(at));
    const home = { x: body[0].x, y: body[0].y, z: body[0].z };
    const sound = this._soundAt(creature);
    if (body.some((b) => b.vanishing)) return false; // (dying: World.takeBody won't)
    const control = this.state.controlSchema === 'creature' && (this._controlled ?? []).some((c) => body.includes(c));
    this._quietSchema = control; // (out of Creature controls while carried, back in when put down: no sounds, no zoom)
    if (this.selected.some((c) => body.includes(c))) this._setSelected(this.selected.filter((c) => !body.includes(c)));
    this._quietSchema = false;
    const records = this.world.takeBody(body);
    if (!records) return false;
    this.heldBodies.hold(hand, records, offsets, home, at);
    this.heldBodies.held.get(hand).control = control;
    playWait(sound);
    this._pulse(...CARRY_PULSE.take, hand);
    return true;
  }

  /** XR: a grip let go of the creature it carried: it goes back into the grid (_putHeld). */
  _dropCreature(slot) {
    const hand = this._handOf(slot);
    if (hand && this.heldBodies.held.has(hand)) this._putHeld(hand, this._gripCm(slot));
  }

  /**
   * Puts the creature `hand` carries back into the grid, its head in the nearest cell to where
   * it's let go (`at`: the hand, cm) where the whole body fits, sliding there from the hand,
   * with the Select tool's target sound. With no room near, it goes near where it was taken from.
   */
  _putHeld(hand, at) {
    const h = this.heldBodies.release(hand);
    if (!h) return;
    const from = h.offsets.map((o) => { const p = o.clone().add(at); return fromCm(p.x, p.y, p.z, p); }); // each block, let go (lattice units)
    const cell = this._nearestFit(h.records, from[0], DROP_SEARCH) ?? this._nearestFit(h.records, new THREE.Vector3(h.home.x, h.home.y, h.home.z), DROP_SEARCH_HOME);
    const head = cell && this.world.putBody(h.records, cell.x, cell.y, cell.z);
    if (!head) {
      if (h.control) this._xrPovZoom(null); // (it was controlled: the zoom it kept goes)
      return void playSfx('ineffective', 0); // (nowhere at all: it's gone)
    }
    // put down, it's the selection (and, if it was, controlled again)
    this._quietSchema = h.control;
    this._setSelected([head]);
    if (h.control) this.setControlSchema('creature');
    this._quietSchema = false;
    if (!this.state.paused) {
      h.records.forEach((r, i) => this.world.slideIn(this.world.get(cell.x + r.dx, cell.y + r.dy, cell.z + r.dz), from[i], DROP_SLIDE_S));
    }
    playAssign(this._soundAt(head));
    this._pulse(...CARRY_PULSE.drop, hand);
  }

  /** The cell nearest point `p` (lattice units), within `radius`, where a body (World.takeBody's records) fits with its head there; null if none. */
  _nearestFit(records, p, radius) {
    const cx = Math.round(p.x), cy = Math.round(p.y), cz = Math.round(p.z), cells = [];
    for (let x = cx - radius; x <= cx + radius; x++) {
      for (let y = cy - radius; y <= cy + radius; y++) {
        for (let z = cz - radius; z <= cz + radius; z++) {
          if (isValidCell(x, y, z)) cells.push({ x, y, z, d: cmDist2(x - p.x, y - p.y, z - p.z) });
        }
      }
    }
    cells.sort((a, b) => a.d - b.d);
    return cells.find((c) => this.world.fitsBody(records, c.x, c.y, c.z)) ?? null;
  }

  /**
   * Per frame: the touch balls go in front of their controllers, at the build's scale and
   * turned with it, brighter on a block a grip would hold (more on a creature, or carrying one);
   * carried creatures follow their hands.
   */
  _updateHeld() {
    touchBallTime.value = performance.now() / 1000;
    this.worldRoot.getWorldQuaternion(_ballQuat);
    const touching = this._ballsTouching();
    const toolBlocks = []; // (the right ball, with a block tool: drawn as that block by heldBodies)
    for (const hand of ['left', 'right']) {
      const slot = this.hands[hand];
      if (!slot) continue;
      const ball = slot.ball;
      this._touchBallPos(slot, ball.position);
      ball.quaternion.copy(_ballQuat);
      ball.scale.setScalar(this.worldRoot.scale.x);
      const playing = this.state.screen === 'playing';
      const held = this.heldBodies.held.has(hand);
      const block = !held && playing ? this._blockTouched(slot) : null;
      const hot = held || touching || (block && this._creatureOf(block)) ? 1 : block ? 0.45 : 0;
      ball.material.uniforms.uHot.value += (hot - ball.material.uniforms.uHot.value) * 0.3; // (eases)
      // the right ball (the tools' hand) looks like its tool: Select's energy, Delete's red
      // wireframe (Void's, white), a block tool's block
      const tool = hand === 'right' ? this._activeTool() : SELECT_TOOL;
      const look = tool.id === TOOL.SELECT ? 'energy' : tool.id === TOOL.DELETE ? 'delete' : tool.block === BLOCK.VOID ? 'void' : 'block';
      ball.material.visible = look === 'energy';
      const wire = (ball.userData.wire ??= this._ballWire(ball));
      wire.visible = look === 'delete' || look === 'void';
      wire.material.color.set(look === 'delete' ? '#ff3030' : '#e8eef8');
      if (look === 'block' && ball.visible) toolBlocks.push({ type: tool.block, at: this._gripCm(slot) });
      // carrying: a steady, soft hum (the creature wriggling)
      const h = this.heldBodies.held.get(hand);
      if (h && (h.humAt ?? 0) <= performance.now() / 1000) {
        h.humAt = performance.now() / 1000 + CARRY_HUM_EVERY;
        this._pulse(...CARRY_PULSE.hum, hand);
      }
    }
    if (!this.heldBodies.held.size) return this.heldBodies.update(() => null, toolBlocks);
    this.heldBodies.update((hand) => (this.hands[hand] ? this._gripCm(this.hands[hand]) : null), toolBlocks);
  }

  /**
   * Options → Accessibility → XR Control Guides: what each of `hand`'s buttons and sticks does
   * right now, { componentId: text } (motion-controllers ids; ControllerGuide shows them).
   * Nothing for a button that does nothing just now.
   */
  _guideTexts(hand) {
    const s = this.state, playing = s.screen === 'playing' && !s.paused;
    const slot = this.hands[hand];
    const holding = this.heldBodies.held.has(hand) || !!this._panelGrabs[hand] || !!this._grab?.hands.includes(slot);
    const sel = this.selected.length > 0, creature = s.controlSchema === 'creature';
    const t = {};
    t['xr-standard-squeeze'] = holding ? 'Let go to drop' : 'Grab\n×2: Dock / undock panels\n×3: Summon panels';
    if (holding) t['xr-standard-thumbstick'] = '↕ Push / pull\n↔ Turn the build';
    else if (this._scrollPanel && this._uiHand === hand) t['xr-standard-thumbstick'] = '↕ Scroll';
    else if (this._xrStepHand === hand) {
      t['xr-standard-thumbstick'] = '↕ Step through Options\n↔ A slider';
      t[hand === 'right' ? 'a-button' : 'x-button'] = 'Choose';
      t[hand === 'right' ? 'b-button' : 'y-button'] = 'Back a level';
      return t;
    }
    if (hand === 'right') {
      const tool = this._activeTool();
      t['xr-standard-trigger'] = !playing || this._uiHand !== 'left' && this._menuPanelHover ? 'Press'
        : tool.id === TOOL.SELECT ? (sel && this._targeting ? 'Select / send here' : 'Select')
        : tool.id === TOOL.DELETE ? 'Delete' : `Place ${tool.label}`;
      if (!holding && !t['xr-standard-thumbstick']) {
        const stick = [];
        if (this.toolsAvailable()) stick.push('↔ Tool');
        if (sel || creature) stick.push(creature ? 'Click: Observer' : 'Click: control it');
        if (stick.length) t['xr-standard-thumbstick'] = stick.join('\n');
      }
      if (sel && playing) {
        t['a-button'] = 'Excrete\n(hold + left stick: aim)';
        t['b-button'] = 'Consume\n(hold + left stick: aim)';
      }
    } else {
      t['xr-standard-trigger'] = 'Press panels';
      if (!holding && !t['xr-standard-thumbstick'] && playing && this._steerTargets().length) t['xr-standard-thumbstick'] = 'Steer\nClick: away from you';
      t['y-button'] = sel && playing ? 'Wander' : 'Options';
      if (sel && playing) t['x-button'] = this._canMate() ? 'Mate\n(hold + right stick: with which)' : 'Wait';
      t.menu = 'Leave XR';
      if (!t['xr-standard-thumbstick'] && playing) t['xr-standard-thumbstick'] = 'Steer a selected critter';
    }
    return t;
  }

  /** Touch ball `ball`'s wireframe (its cell's edges; the Delete tool's look), as its child. */
  _ballWire(ball) {
    const wire = new THREE.LineSegments(
      (this._ballWireGeo ??= new THREE.EdgesGeometry(this._touchBallGeo)),
      new THREE.LineBasicMaterial({ color: '#ff3030', transparent: true, depthWrite: false, toneMapped: false }),
    );
    wire.raycast = () => {};
    wire.renderOrder = 5;
    wire.visible = false;
    ball.add(wire);
    return wire;
  }

  /**
   * XR: whether the two touch balls touch each other (centres closer than a cell's inradius
   * plus its circumradius, at the build's scale); both controllers buzz while they do, with a
   * bump as they meet (BALL_TOUCH_PULSE).
   */
  _ballsTouching() {
    const l = this.hands.left, r = this.hands.right;
    const now = performance.now() / 1000;
    const reach = (1 + (this._touchBallGeo?.boundingSphere?.radius ?? 1)) * this.worldRoot.scale.x;
    const on = !!(l?.ball && r?.ball && this._touchBallPos(l).distanceTo(this._touchBallPos(r)) < reach);
    if (!on) return void (this._ballsMet = null);
    const first = !this._ballsMet;
    if (first || this._ballsMet <= now) {
      for (const hand of ['left', 'right']) this._pulse(...(first ? BALL_TOUCH_PULSE.meet : BALL_TOUCH_PULSE.buzz), hand);
      this._ballsMet = now + CARRY_HUM_EVERY;
    }
    return true;
  }

  /** (Re)start a grab whenever a grip is pressed or released, from the build's current pose (the grips holding blocks: gripHeld). */
  _beginGrab() {
    const held = ['left', 'right'].map((h) => this.hands[h]).filter((sl) => sl && sl.gripHeld);
    const r = this.worldRoot;
    if (!held.length) {
      this._grab = null;
      return;
    }
    const base = { pos: r.position.clone(), quat: r.quaternion.clone(), scale: r.scale.x };
    if (held.length === 1) {
      this._grab = { ...base, hands: held, p0: this._gripPos(held[0]) };
    } else {
      const a = this._gripPos(held[0]), b = this._gripPos(held[1]);
      this._grab = { ...base, hands: held, mid0: a.clone().add(b).multiplyScalar(0.5), v0: b.clone().sub(a) };
    }
  }

  /**
   * One grip: translate the build with the hand.
   * Both grips: the midpoint between the hands translates it, the change in the hand-to-hand
   * direction rotates it, and the change in hand distance scales it — all about the midpoint.
   */
  _updateGrab() {
    const g = this._grab;
    if (!g) return;
    const r = this.worldRoot;
    if (g.hands.length === 1) {
      r.position.copy(g.pos).add(this._gripPos(g.hands[0]).sub(g.p0));
      return;
    }
    const a = this._gripPos(g.hands[0]), b = this._gripPos(g.hands[1]);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const v = b.clone().sub(a);
    const len0 = g.v0.length(), len = v.length();
    if (len0 < 1e-4 || len < 1e-4) return;
    const newScale = THREE.MathUtils.clamp((g.scale * len) / len0, CM * GRAB_MIN_SCALE, CM * GRAB_MAX_SCALE);
    const s = newScale / g.scale;
    const q = new THREE.Quaternion().setFromUnitVectors(g.v0.clone().normalize(), v.normalize());
    r.quaternion.copy(q).multiply(g.quat);
    r.scale.setScalar(newScale);
    r.position.copy(g.pos).sub(g.mid0).multiplyScalar(s).applyQuaternion(q).add(mid);
  }

  /**
   * XR: taking a creature's view (Creature controls) zooms the build in XR_POV_ZOOM× about its
   * head, so it's big in front of you; back to Observer (`creature` null) zooms it back to the
   * size it had before, about the head again. Both over ZOOM_OUT_S (_stepXrZoom). Outside XR
   * the camera flies in instead (_startCreatureView).
   */
  _xrPovZoom(creature) {
    if (!this._immersive) return void (this._xrPov = null);
    const r = this.worldRoot;
    if (creature) {
      if (this._xrPov) return; // (already zoomed in)
      this._xrPov = { creature, scale0: r.scale.x };
      this._startXrZoom(creature, Math.min(r.scale.x * XR_POV_ZOOM, CM * GRAB_MAX_SCALE));
    } else if (this._xrPov) {
      const alive = (this._controlled ?? []).find((c) => this.world.get(c.x, c.y, c.z) === c);
      this._startXrZoom(alive ?? this._xrPov.creature, this._xrPov.scale0);
      this._xrPov = null;
    }
  }

  /** Starts zooming the build to scale `to`, keeping `creature`'s head where it is now. */
  _startXrZoom(creature, to) {
    const r = this.worldRoot;
    r.updateWorldMatrix(true, false);
    this._xrZoom = { creature, from: r.scale.x, to, t: 0, pivot: r.localToWorld(this._headCm(creature)) };
  }

  /** Per frame (XR): the zoom _startXrZoom started, eased; a grip taking hold of the build ends it there. */
  _stepXrZoom(dt) {
    const z = this._xrZoom;
    if (!z) return;
    if (this._grab) return void (this._xrZoom = null); // (the hands have it now)
    z.t = Math.min(1, z.t + dt / ZOOM_OUT_S);
    const s = z.from * Math.pow(z.to / z.from, THREE.MathUtils.smootherstep(z.t, 0, 1)); // (evenly in ratio: steady to the eye)
    const r = this.worldRoot;
    r.scale.setScalar(s);
    r.position.copy(z.pivot).sub(this._headCm(z.creature).multiplyScalar(s).applyQuaternion(r.quaternion)); // (the head stays put)
    if (z.t >= 1) this._xrZoom = null;
  }

  /** `c`'s head as drawn (sliding), cm in lattice space; gone from the world: the cell it was last in. */
  _headCm(c) {
    const out = new THREE.Vector3();
    if (this.world.get(c.x, c.y, c.z) === c) return this.world.renderedPosition(c, this.world.time, out);
    return toCm(c.x, c.y, c.z, out);
  }

  _headPose() {
    const pos = this.camera.getWorldPosition(new THREE.Vector3());
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    return { pos, dir };
  }

  /** Put the grid origin 50 cm in front of the player's eyes. */
  /**
   * Starting a game (New / Load): put the player 50 cm from the grid origin.
   * Browser: camera back to its start spot, looking at the origin.
   * XR: the build is reset to life size / upright and its origin placed 50 cm in front of the eyes.
   */
  _resetPlayerView() {
    this.heldBodies.clear(); // (they were the old world's)
    this.heldBodies.update(() => null);
    this._xrPov = this._xrZoom = null; // (life size again)
    if (this._immersive) {
      this._grab = null;
      this.worldRoot.quaternion.identity();
      this.worldRoot.scale.setScalar(CM);
      this._placeWorldInFront();
    } else {
      this.worldRoot.position.set(0, 0, 0);
      this.controls.target.set(0, 0, 0);
      this._straighten();
      this.camera.position.copy(START_CAMERA);
      this.camera.up.set(0, 1, 0); // upright again (the trackball may have tipped it)
      this._camSafe = null; // a jump, not a move: no collision sweep from the old spot
      this.camera.lookAt(0, 0, 0);
      this.controls.update();
    }
  }

  _placeWorldInFront() {
    const { pos, dir } = this._headPose();
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    this.worldRoot.position.copy(pos).addScaledVector(dir, 0.5);
  }

  /**
   * Applies Options → Background: the solid colour, the skybox panorama, or passthrough
   * (nothing drawn behind the scene, in an XR passthrough session; elsewhere the solid colour).
   */
  _applyBackground() {
    const ar = this.renderer.xr.isPresenting && this._xrMode === 'immersive-ar';
    const mode = this.state.background;
    // in a passthrough (immersive-ar) session three.js always clears to transparent, so a plain
    // colour background would show the room: draw the colour as a texture there instead
    const solid = ar ? this._solidTexture() : BG;
    // the handheld view has no AR session: its passthrough is the rear camera (solid until it shows)
    const rearCamera = this.state.handheld && mode === 'passthrough';
    if (rearCamera && !this.cameraFeed.failed) {
      this.cameraFeed.start(
        () => this._applyBackground(),
        (e) => {
          console.warn('[grid-game] camera unavailable for passthrough:', e?.message ?? e);
          this.toast('Couldn’t open the camera for passthrough', 'error');
          this._applyBackground();
        },
      );
    } else if (!rearCamera) this.cameraFeed.stop();
    if (mode === 'passthrough' && ar) this.scene.background = null;
    else if (rearCamera && this.cameraFeed.texture) this.scene.background = this.cameraFeed.texture;
    else if (mode === 'skybox') this.scene.background = this._skybox() ?? solid; // the colour until it has loaded
    else this.scene.background = solid;
  }

  /** The solid background colour as a 1-pixel texture (drawn, unlike a colour, in passthrough sessions). */
  _solidTexture() {
    if (!this._solidTex) {
      const c = BG.clone().convertLinearToSRGB();
      const px = new Uint8Array([c.r * 255, c.g * 255, c.b * 255, 255].map(Math.round));
      this._solidTex = new THREE.DataTexture(px, 1, 1);
      this._solidTex.colorSpace = THREE.SRGBColorSpace;
      this._solidTex.needsUpdate = true;
    }
    return this._solidTex;
  }

  /** The skybox texture: loaded on first use (then applied, if Skybox is still chosen); null until then. */
  _skybox() {
    if (this._skyboxTexture) return this._skyboxTexture;
    if (!this._skyboxLoading) {
      this._skyboxLoading = true;
      new THREE.TextureLoader().load(
        SKYBOX_URL,
        (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping; // a 2:1 panorama all around
          tex.colorSpace = THREE.SRGBColorSpace;
          this._skyboxTexture = tex;
          this._applyBackground();
        },
        undefined,
        () => this.toast('Couldn’t load the skybox image (img/space.jpg)', 'error'),
      );
    }
    return null;
  }

  /** A haptic pulse on `hand`'s controller, at Options → Accessibility → Vibration's strength (none at Off). */
  _pulse(intensity, ms, hand = 'right') {
    intensity = Math.min(1, intensity * this.state.vibration); // (1: the most a controller does)
    if (intensity <= 0) return;
    const gp = this.hands[hand]?.source?.gamepad;
    const act = gp?.hapticActuators?.[0];
    try {
      if (act?.pulse) act.pulse(intensity, ms);
      else gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: intensity });
    } catch {
      /* ignore */
    }
  }

  /**
   * A trigger (`hand`'s) on what its pointer is on in a panel: a resize handle (held: resizes),
   * a toggle button, an action, the Tool dropdown or a tool, a debug tablet control, a menu
   * item or slider (held: drags it). Returns whether it pressed something.
   */
  /** `hand`'s press on a panel ends (its trigger let go, or its probe pulled back): a slider or resize it was dragging stops. */
  _releaseUi(hand) {
    if (this._uiPress !== hand) return;
    const slider = this._sliderDrag;
    this._uiPress = null;
    this._sliderDrag = null;
    this._endResize();
    if (slider === 'xrResolution') this._restartXR(); // (let go: the new resolution takes a new session)
    if (slider === 'textSize') this.commitTextSize(); // (let go: the panels take the new size)
  }

  /**
   * XR: `hand`'s probe (its touch ball) against a panel's face: the visible panel it's on (its
   * centre in front of the face, within reach, over the panel), nearest first; null if none.
   * { origin, dir }: a ray straight into the face from in front of the probe (what it's over),
   * `depth`: how far its centre is in front of the face, `r`: the probe's size (both m).
   * The build zoomed in (a creature's view: XR_POV_ZOOM), the ball is bigger, but it presses
   * panels as at life size (else it would be on the panels docked on its own controller).
   */
  _pokeAt(hand) {
    const slot = this.hands[hand];
    if (!slot?.ball?.visible) return null;
    const r = (this._touchBallGeo?.boundingSphere?.radius ?? 1) * Math.min(this.worldRoot.scale.x, CM);
    slot.ctrl.updateMatrixWorld();
    const p = new THREE.Vector3(0, 0, -(TOUCH_BALL_GAP + r)).applyMatrix4(slot.ctrl.matrixWorld);
    let best = null;
    for (const { panel } of Object.values(this._panels)) {
      const m = panel.mesh;
      if (!m.visible || !panel.box) continue;
      m.updateWorldMatrix(true, false);
      const local = m.worldToLocal(p.clone());
      const b = panel.boxMetres();
      if (local.x < b.left || local.x > b.right || local.y < b.bottom || local.y > b.top) continue;
      const depth = local.z * m.getWorldScale(_pokeScale).x;
      if (depth > r + POKE_REACH_M || depth < -2 * r) continue; // (too far in front, or right through it)
      if (best && Math.abs(depth) >= Math.abs(best.depth)) continue;
      const n = new THREE.Vector3(0, 0, 1).transformDirection(m.matrixWorld);
      best = { origin: p.clone().addScaledVector(n, 0.05), dir: n.clone().negate(), depth, r };
    }
    return best;
  }

  _pressUi(hand) {
    if (this._resizeHover) {
      this._resizing = this._resizeHover;
      this._uiPress = hand;
      return true;
    }
    const hud = {
      menu: () => this.toggleMenu(),
      debug: () => {
        playTick();
        debugSections.toggle('panel');
      },
      performance: () => this.togglePerformance(),
      rightHud: () => this.toggleRightHud(),
      view: () => this.toggleHmd(),
      tools: () => this.toggleToolsOpen(),
      eat: () => this.selectedEat(),
      excrete: () => this.selectedExcrete(),
      mate: () => this.selectedMate(),
    }[this._hudHover];
    if (hud) {
      hud();
      return true;
    }
    if (this._toolHover != null) {
      this.selectTool(this._toolHover);
      return true;
    }
    if (this._tabletHover) {
      // pointing at the debug tablet: presses what it points at (a section header, a button), or
      // sets the slider there (held: drags it, as in Options)
      const id = this._tabletHoverId;
      const slider = id ? this.debugTablet.sliderValueAt(this._tabletHoverUV, id) : null;
      if (slider != null) {
        this._sliderDrag = id;
        this._uiPress = hand;
        this._dragSlider(id, slider);
      } else if (id) this._tabletAction(id);
      return true;
    }
    if (this._perfHover) return true; // (Performance's figures: nothing to press, but not a press outside Options either)
    if (this.isMenuOpen() && this._menuHover) {
      const slider = this.menuPanel.sliderValueAt(this._menuHoverUV, this._menuHover);
      if (slider != null) {
        this._sliderDrag = this._menuHover; // hold the trigger to drag
        this._uiPress = hand;
        this._dragSlider(this._menuHover, slider);
      } else this.menuAction(this._menuHover);
      return true;
    }
    return false;
  }

  /** The left trigger: presses what the left controller points at in a panel (it doesn't use tools). */
  _onLeftTrigger() {
    if (this._uiHand === 'left') this._pressUi('left');
  }

  /** `tap`: a gaze tap (no letting go to wait for: Delete takes one block at once). */
  _onRightTrigger(tap = false) {
    const mine = this._uiHand !== 'left'; // (the pointer on a panel is the right's, or the gaze's)
    if (mine && this._pressUi('right')) return;
    if (this.isMenuOpen()) {
      if (!(mine && this._menuPanelHover)) this.resume(); // clicked outside the pause panel
      return;
    }
    if (this.state.screen === 'playing') {
      if (tap || !this._startDeleteHold('xr')) this.useTool(); // (Delete: on letting go, the cluster if held: selectend)
      // a second press soon after, on the same creature: a double press (like a double-click)
      const creature = this._creatureOf(this.target?.block);
      const now = performance.now();
      const prev = this._lastTrigger;
      this._lastTrigger = { t: now, creature };
      if (creature && prev?.creature === creature && now - prev.t < XR_DOUBLE_PRESS_MS) {
        this._lastTrigger = null;
        this._switchToCreature(creature);
      }
    }
  }

  /**
   * Right Touch thumbstick flicked left/right cycles tools (XR, and window mode when the
   * browser exposes the Touch controllers as gamepads). Re-arms once the stick recentres.
   */
  _touchStickTools(gp) {
    if (this.state.screen !== 'playing') return; // (paused too: picking a tool is fine with Options open)
    const x = (gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0]) || 0; // xr-standard: thumbstick = axes 2/3
    if (this._stickArmed && Math.abs(x) > 0.65) {
      this._stickArmed = false;
      this.cycleTool(x > 0 ? 1 : -1);
    } else if (Math.abs(x) < 0.3) {
      this._stickArmed = true;
    }
  }

  _pollGamepads() {
    this._steerStick = null; // set again below while the left stick steers a creature
    // a hand gripping something: its thumbstick up / down pushes that away or reels it in, left /
    // right turns the build about its ray (_pushHeld), and does nothing else
    const holding = {};
    for (const hand of ['left', 'right']) {
      const gp = this.hands[hand]?.source?.gamepad;
      const axis = (i) => {
        const v = (gp && (gp.axes.length >= 4 ? gp.axes[2 + i] : gp.axes[i])) || 0;
        return Math.abs(v) < 0.2 ? 0 : v;
      };
      holding[hand] = this._pushHeld(hand, axis(0), axis(1), this._dt ?? 0);
    }
    // pointing at Options (a menu taller than the panel): that hand's thumbstick up / down scrolls it
    const sgp = this._scrollPanel && !holding[this._uiHand] && this.hands[this._uiHand]?.source?.gamepad;
    if (sgp) {
      const y = (sgp.axes.length >= 4 ? sgp.axes[3] : sgp.axes[1]) || 0;
      if (Math.abs(y) > 0.2) this._scrollPanel.scrollBy(y * MENU_SCROLL_PX_S * (this._dt ?? 0));
    }
    // ...and the other stick steps through it (threejs-ui), which then does nothing else
    this._xrStepHand = this._xrMenuStep(holding);
    const rgp = this.hands.right?.source?.gamepad;
    if (rgp) {
      if (!holding.right && !this._aim?.gp && this._xrStepHand !== 'right') this._touchStickTools(rgp); // (not while the right stick aims a left-hand Mate)
      const playing = this.state.screen === 'playing' && !this.state.paused;
      const stick = !!rgp.buttons[3]?.pressed; // thumbstick click: Observer ↔ Creature controls (like the gamepad's R3)
      if (stick && !this._rightStickWas && playing) this.toggleControlSchema();
      this._rightStickWas = stick;
    }
    // the left stick: aims a held A / B (Excrete / Eat), else, under Creature controls, steers
    // the controlled creature (as the gamepad's does); not while it scrolls Options
    const lgpStick = this.hands.left?.source?.gamepad;
    const scrolling = (this._scrollPanel && this._uiHand === 'left') || holding.left || this._xrStepHand === 'left';
    const lx = (i) => {
      const v = (lgpStick && !scrolling && (lgpStick.axes.length >= 4 ? lgpStick.axes[2 + i] : lgpStick.axes[i])) || 0;
      return Math.abs(v) < 0.18 ? 0 : v;
    };
    const aiming = this._xrAim(rgp, lx);
    if (!aiming && this._steerTargets().length && this.state.screen === 'playing' && !this.state.paused) {
      if (lgpStick?.buttons[3]?.pressed) this._steerAway(); // left stick held in (like the gamepad's L3): straight away from the view
      else this._steerControlled(lx(0), lx(1));
    }
    // The Quest Browser uses the left Menu (≡) button as "Back" (it leaves XR: _trapBackButton),
    // so the menu is opened with the Menu button on the left HUD; the Y button is a shortcut for it.
    // Left Y: with a creature selected (while playing), puts it in Wander; otherwise it opens
    // the menu. Left X puts a selected creature back in Wait.
    const lgp = this.hands.left?.source?.gamepad;
    if (lgp && this._xrStepHand === 'left') this._leftMenuWas = this._leftXWas = true; // (X / Y work Options meanwhile: pressed then, they wait to be let go)
    else if (lgp) {
      const playing = this.state.screen === 'playing' && !this.state.paused;
      const y = !!lgp.buttons[5]?.pressed;
      if (y && !this._leftMenuWas) {
        if (playing && this.selected.length) this.selectedBehavior(BEHAVIOR.WANDER);
        else this.toggleMenu();
      }
      this._leftMenuWas = y;
      const x = !!lgp.buttons[4]?.pressed;
      if (x && !this._leftXWas && playing) {
        // X: Mate (held: the right stick picks with which one), when one could; else Wait
        if (this._canMate() && !this._aim) this._aim = { kind: 'mate', source: 'xr', gp: lgp, button: 4, stick: null };
        else if (!this._aim) this.selectedBehavior(BEHAVIOR.WAIT);
      }
      this._leftXWas = x;
    }
  }

  /**
   * XR: while a controller points at Options, the stick of the controller Options is docked on (docked
   * on the pointing one, or not docked: the other's) steps through it, as the gamepad does (threejs-ui):
   * the lit control starts at the one pointed at (and jumps to it whenever the ray moves onto another),
   * up / down go through the menu, left / right go across a dropdown's choices or step a slider, A / X presses, B / Y goes up a level.
   * The pointing controller's stick scrolls it (_pollGamepads). Returns the stepping hand, or null.
   */
  _xrMenuStep(holding) {
    const s = this.state, ray = this._uiHand;
    const was = (this._xrStep ??= { ray: null, arm: {}, a: true, b: true });
    if (!this._menuPanelHover || !this.isMenuOpen() || (ray !== 'left' && ray !== 'right')) {
      Object.assign(was, { ray: null, a: true, b: true });
      return null;
    }
    const e = this._panels.options;
    const hand = e.dock && e.dock !== ray ? e.dock : ray === 'left' ? 'right' : 'left';
    const gp = this.hands[hand]?.source?.gamepad;
    if (!gp || holding[hand]) return null;
    const model = menuModel(s), items = focusables(model);
    const cells = focusCells(model, items, this.menuPanel.optionCols);
    // the ray moved onto another control: that one's lit, and the stick goes on from there
    const hover = this._menuHover;
    if (hover !== was.ray && items.some((it) => it.id === hover)) this.setState({ menuFocus: hover });
    was.ray = hover;
    const axis = (i) => (gp.axes.length >= 4 ? gp.axes[2 + i] : gp.axes[i]) || 0;
    const flick = (k, v) => {
      if (was.arm[k] !== false && Math.abs(v) > 0.6) {
        was.arm[k] = false;
        return Math.sign(v);
      }
      if (Math.abs(v) < 0.3) was.arm[k] = true;
      return 0;
    };
    let idx = items.findIndex((it) => it.id === this.state.menuFocus);
    const dy = flick('y', axis(1)); // (down: on through the list)
    if (dy && items.length) {
      idx = idx < 0 ? 0 : stepCell(cells, idx, dy < 0 ? 'up' : 'down'); // (round from the bottom to the top, and back)
      this.setState({ menuFocus: items[idx].id });
      this.menuPanel.scrollToShow(items[idx].id);
      this._pulse(...PANEL_PULSE.zone, hand);
      playTick();
    }
    const dx = flick('x', axis(0));
    if (dx && cells[idx]?.choice) {
      const next = stepCell(cells, idx, dx < 0 ? 'left' : 'right');
      if (next !== idx) {
        idx = next;
        this.setState({ menuFocus: items[idx].id });
        this._pulse(...PANEL_PULSE.zone, hand);
        playTick();
      }
    }
    const it = items[idx];
    if (dx && it?.slider) {
      this._setSlider(it.id, it.slider.value + dx * it.slider.step); // one notch
      playTick();
    }
    const a = !!gp.buttons[4]?.pressed, b = !!gp.buttons[5]?.pressed; // A / X, B / Y
    if (a && !was.a && it && !it.slider) this._keyMenuGo(it.id);
    if (b && !was.b) {
      playTick();
      if (this.state.dropdown) this._closeDropdown();
      else if (sectionOf(model, this.state.menuFocus)) this._closeSection();
      else if (this.state.menu !== 'main') this._keyMenuGo('back');
    }
    Object.assign(was, { a, b });
    return hand;
  }

  // ---------------------------------------------------------------- per-frame
  _setRayFromController(hand = 'right') {
    const ctrl = this.hands[hand]?.ctrl;
    if (!ctrl) return false;
    ctrl.updateMatrixWorld();
    const origin = new THREE.Vector3().setFromMatrixPosition(ctrl.matrixWorld);
    const dir = new THREE.Vector3(0, 0, -1).transformDirection(ctrl.matrixWorld);
    this.raycaster.set(origin, dir);
    return true;
  }

  /** Hands-free XR: the ray along the gaze (the centre of view). */
  _setRayFromHead() {
    const { pos, dir } = this._headPose();
    this.raycaster.set(pos, dir);
    return true;
  }

  /**
   * The pointer in the view's own terms: in 3D: SBS (Half) each half of the screen shows the
   * whole view; in Full, the middle half of it (each eye's view is half as wide).
   */
  _viewMouse() {
    const view = this.state.screenView;
    if (!SCREEN_STEREO_VIEWS.includes(view)) return this.mouse;
    const u = (this.mouse.x + 1) / 2;
    const x = (u < 0.5 ? u * 2 : u * 2 - 1) * 2 - 1; // (across the eye's view)
    return new THREE.Vector2(view === 'sbsFull' ? x / 2 : x, this.mouse.y);
  }

  /**
   * What the raycaster's ray is on in the panels: sets the hover state (a resize handle, a
   * toggle button, an action or tool, a debug tablet control, a menu item) and returns the hit,
   * or null when it misses them (or only crosses their clear margins).
   */
  _pointAtPanels(gaze, menuOpen, menuShown) {
    this.raycaster.far = 3;
    const targets = [];
    if (this.rightHud.mesh.visible) targets.push(this.rightHud.mesh);
    if (menuShown) targets.push(this.menuPanel.mesh);
    if (this.perfTablet.mesh.visible) targets.push(this.perfTablet.mesh);
    if (this.debugTablet.mesh.visible) targets.push(this.debugTablet.mesh);
    if (this.viewPanel.mesh.visible) targets.push(this.viewPanel.mesh);
    for (const hit of this.raycaster.intersectObjects(targets, false)) {
      const key = XR_PANEL_ORDER.find((k) => this._panels[k].panel.mesh === hit.object);
      const { panel } = this._panels[key];
      if (!panel.inBox(hit.uv)) continue;
      if (!gaze && panel.onResizeHandle(hit.uv)) {
        // the trigger, held, resizes it (the gaze can't hold)
        this._resizeHover = key;
        panel.handleHot = true;
        return hit;
      }
      if (key === 'performance') {
        if (panel.onToggle(hit.uv)) this._hudHover = 'performance';
        else this._perfHover = true;
        return hit;
      }
      if (key === 'debug') {
        this._tabletHover = true; // (the grip takes it)
        this._tabletHoverId = this.debugTablet.hitTest(hit.uv);
        this._tabletHoverUV = hit.uv;
        // dragging a slider (Debug → Graphs): follow the ray along its track while the trigger is held
        if (this._sliderDrag && this._tabletHoverId === this._sliderDrag) {
          this._dragSlider(this._sliderDrag, this.debugTablet.sliderValueAt(hit.uv, this._sliderDrag));
        }
        if (this._tabletHoverId === 'toggle') {
          this._tabletHoverId = null;
          this._tabletHover = false;
          this._hudHover = 'debug';
        }
        return hit;
      }
      if (key === 'view') {
        if (panel.onToggle(hit.uv)) this._hudHover = 'view';
        return hit;
      }
      if (key === 'right') {
        const slot = this.rightHud.hitTest(hit.uv);
        if (slot === 'toggle' || slot === 'tools' || slot === 'eat' || slot === 'excrete' || slot === 'mate') this._hudHover = slot === 'toggle' ? 'rightHud' : slot;
        else if (slot != null) this._toolHover = slot;
        return hit;
      }
      if (this.menuPanel.onToggle(hit.uv)) {
        this._hudHover = 'menu';
        return hit;
      }
      if (menuOpen) {
        // only the visible panel counts; its transparent margin is "outside"
        this._menuHover = this.menuPanel.hitTest(hit.uv);
        this._menuHoverUV = hit.uv;
        // the gaze sets a slider only from its track (its label would mean the minimum)
        if (gaze && this._menuHover && this.menuPanel.sliderValueAt(hit.uv, this._menuHover) != null &&
          !this.menuPanel.onSliderTrack(hit.uv, this._menuHover)) this._menuHover = null;
        // dragging a slider: follow the ray along its track while the trigger is held
        if (this._sliderDrag && this._menuHover === this._sliderDrag) {
          this._dragSlider(this._sliderDrag, this.menuPanel.sliderValueAt(hit.uv, this._sliderDrag));
        }
        this._menuPanelHover = true;
        return hit;
      }
    }
    return null;
  }

  _updateTarget() {
    this.placeHL.visible = false;
    this.deleteHL.visible = false;
    this._hoverCreature = null;
    this.targetHL.visible = false;
    this.world.setDithered(null);
    this.target = null;
    const s = this.state;
    const xr = this._immersive;
    const gaze = xr && this._gazeMode();
    let rayLen = XR_RAY_LENGTH;
    this.rayDot.visible = false;

    const menuOpen = this.isMenuOpen(s);
    const menuShown = xr && this.menuPanel.mesh.visible; // the in-world Options (not with the page's own menus)
    this._menuHover = null;
    this._menuPanelHover = false; // ray is on the pause panel (button or not)
    this._perfHover = false; // ray is on the Performance panel (off its button)
    this._tabletHover = false;
    this._tabletHoverId = null; // the tablet control under the ray (a section header)
    this._hudHover = null;
    this._toolHover = null; // the tool slot under the pointer
    for (const { panel } of Object.values(this._panels)) panel.handleHot = false;
    this._gazeHit = null; // hands-free XR: the control under the gaze ({ key, point, distance })
    this._resizeHover = null;
    let uiHit = null;
    this._uiHand = null;
    this.rayDotLeft.visible = false;
    this.rayLineLeft.visible = false;

    // UI first: the panels (Options, Performance, Debug, the Edit panel), under the right controller's ray (or
    // the gaze); else under the left's (it presses them with its trigger: it can reach the panels
    // docked on the right hand). A hand holding its trigger on a panel keeps it.
    // A probe touching a panel points at what it's over instead (and comes first); pushed into the face, it presses (below).
    const pokes = xr && !gaze ? { left: this._pokeAt('left'), right: this._pokeAt('right') } : {};
    let pointers = !xr ? [] : gaze ? ['gaze'] : this._uiPress === 'left' ? ['left', 'right'] : ['right', 'left'];
    pointers = [...pointers.filter((h) => pokes[h]), ...pointers.filter((h) => !pokes[h])];
    for (const hand of pointers) {
      if (pokes[hand]) this.raycaster.set(pokes[hand].origin, pokes[hand].dir);
      else if (!(hand === 'gaze' ? this._setRayFromHead() : this._setRayFromController(hand))) continue;
      uiHit = this._pointAtPanels(gaze, menuOpen, menuShown);
      if (!uiHit) continue;
      this._uiHand = hand;
      break;
    }
    if (this._resizing) this._panels[this._resizing].panel.handleHot = true;
    // a probe pushed into a panel's face (its centre past POKE_PRESS of its size) presses there, as
    // the trigger would; pulled back out (past POKE_RELEASE) lets go
    for (const hand of ['left', 'right']) {
      const pk = pokes[hand], was = !!this._pokePressed?.[hand];
      const pressed = !!pk && (was ? pk.depth < pk.r * POKE_RELEASE : pk.depth < pk.r * POKE_PRESS && this._uiHand === hand);
      if (pressed && !was && this._pressUi(hand)) this._pulse(0.5, 25, hand);
      if (!pressed && was) this._releaseUi(hand);
      (this._pokePressed ??= {})[hand] = pressed;
    }
    if (uiHit) {
      if (gaze) {
        // what a stare (or a tap) would press; a slider's key includes the value it would set
        let key = null;
        if (this._menuHover) {
          const value = this.menuPanel.sliderValueAt(uiHit.uv, this._menuHover);
          key = `menu:${this._menuHover}${value != null ? `@${value}` : ''}`;
        } else if (this._hudHover) key = `hud:${this._hudHover}`;
        else if (this._toolHover != null) key = `tool:${this._toolHover}`;
        else if (this._tabletHoverId) key = `tablet:${this._tabletHoverId}`;
        if (key) this._gazeHit = { key, point: uiHit.point, distance: uiHit.distance };
      } else if (this._uiHand === 'left') {
        this.rayLineLeft.scale.z = uiHit.distance;
        this.rayLineLeft.visible = true;
        this.rayDotLeft.position.copy(uiHit.point);
        this.rayDotLeft.visible = true;
      } else {
        rayLen = uiHit.distance;
        this.rayDot.position.copy(uiHit.point);
        this.rayDot.visible = true;
      }
    }
    if (menuShown) this.menuPanel.draw(menuOpen ? menuModel(s) : null, this._hudHover === 'menu' ? 'toggle' : this._xrStepHand && s.menuFocus ? s.menuFocus : this._menuHover);
    const rightOnUi = uiHit && this._uiHand !== 'left'; // (the right controller still points into the world while the left is on a panel)

    if (s.screen === 'playing' && !s.paused && !rightOnUi && this.toolsReady(s)) {
      let ok = false;
      if (xr) {
        ok = gaze ? this._setRayFromHead() : this._setRayFromController();
        this.raycaster.far = gaze ? GAZE_RAY_LENGTH : XR_RAY_LENGTH;
      } else if (s.gamepadAim) {
        this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
        this.raycaster.far = DESKTOP_RAY_LENGTH;
        ok = true;
      } else if (this.mouse) {
        this.raycaster.setFromCamera(this._viewMouse(), this.camera);
        this.raycaster.far = DESKTOP_RAY_LENGTH;
        ok = true;
      }
      if (ok) {
        this.target = this._pick();
        if (this.target?.distance != null) {
          rayLen = Math.min(this.target.distance, XR_RAY_LENGTH);
          if (xr && !gaze) {
            this.rayDot.position.copy(this.target.point);
            this.rayDot.visible = true;
          }
        }
        this._showHighlight();
      }
    }

    this.rayLine.scale.z = rayLen;
    this.rayLine.visible = xr && (s.screen === 'playing' || menuOpen);

    // hands-free XR: the reticle, and the stare that clicks
    this.reticle.group.visible = gaze;
    if (gaze) {
      const fire = this.gazeDwell.step(this._dt ?? 0, this._gazeHit);
      const { pos, dir } = this._headPose();
      const distance = uiHit?.distance ?? this.target?.distance ?? IDLE_DISTANCE;
      this.reticle.update(pos, dir, this.camera.getWorldQuaternion(new THREE.Quaternion()), distance, this.gazeDwell.progress);
      if (fire) this._activateGaze();
    }
  }

  /**
   * View Mode → 3D: SBS: the eyes converge at Options → Display → 3D Convergence (m): what's
   * that far away sits at the screen, nearer comes out of it, farther goes behind.
   */
  _setStereoFocus() {
    this.camera.focus = Math.max(this.camera.near * 2, this.state.stereoConvergence);
  }

  /** The 3D views' eye separation (m): Options → Display → 3D Depth × SBS_EYE_SEPARATION (0: flat). */
  _stereoEyeSep() {
    return SBS_EYE_SEPARATION * this.state.stereoDepth;
  }

  /**
   * View Mode → 3D: SBS: each eye in half the screen. Half (for 3D TVs): each keeps the whole
   * screen's aspect, squeezed to half width. Full (for phone viewers like Cardboard): each is
   * drawn at its half's own aspect, unsqueezed.
   */
  _renderSideBySide() {
    const r = this.renderer, cam = this.camera;
    this._sbs ??= new THREE.StereoCamera();
    this._sbs.eyeSep = this._stereoEyeSep();
    this._sbs.aspect = this.state.screenView === 'sbsFull' ? 0.5 : 1; // (each eye's aspect: the camera's times this)
    cam.updateMatrixWorld();
    this._setStereoFocus();
    this._sbs.update(cam);
    r.getSize(_sbsSize);
    const half = _sbsSize.x / 2;
    r.setScissorTest(true);
    [this._sbs.cameraL, this._sbs.cameraR].forEach((eye, i) => {
      r.setViewport(i * half, 0, half, _sbsSize.y);
      r.setScissor(i * half, 0, half, _sbsSize.y);
      r.render(this.scene, eye);
    });
    r.setScissorTest(false);
    r.setViewport(0, 0, _sbsSize.x, _sbsSize.y);
  }

  /** Draws the frame in the current View Mode. */
  _render(dt) {
    const s = this.state;
    if (s.handheld) {
      if (this.cameraFeed.texture) {
        this.renderer.getDrawingBufferSize(_sbsSize);
        this.cameraFeed.fit(((this.cardboard.split ? 0.5 : 1) * _sbsSize.x) / _sbsSize.y);
      }
      this.cardboard.render(this.scene);
    } else if (this.renderer.xr.isPresenting) {
      this.phoneStereo.update(dt, s.background === 'passthrough');
      this.phoneStereo.render(this.scene, this.camera); // a plain render unless Phone Viewer
    } else if (SCREEN_STEREO_VIEWS.includes(s.screenView)) this._renderSideBySide();
    else this.renderer.render(this.scene, this.camera);
  }

  _pick() {
    const hits = this.raycaster.intersectObjects(this.world.pickMeshes, false);
    // (hidden Fog, Options → Fog off, isn't there to point at)
    const h = hits.find((x) => x.instanceId != null && (this.state.fog || this.world.blockAtHit(x)?.type !== BLOCK.FOG));
    if (!h) {
      // Empty world: allow placing the first block at the origin.
      if (this.world.size === 0) return { block: null, place: [0, 0, 0], placeFree: true, faceType: null };
      return null;
    }
    const block = this.world.blockAtHit(h);
    if (!block) return null;
    const face = faceFromNormal(h.face.normal);
    const place = [block.x + face.offset[0], block.y + face.offset[1], block.z + face.offset[2]];
    return {
      block,
      faceType: face.type,
      place,
      placeFree: isValidCell(...place) && !this.world.has(...place),
      distance: h.distance,
      point: h.point.clone(),
    };
  }

  _showHighlight() {
    const t = this.target;
    const tool = this._activeTool();
    // Delete target: see-through (dithered) so you can tell what's behind it
    this.world.setDithered(t && tool.id === TOOL.DELETE && !this._deleteHold?.armed ? t.block : null); // (held: the whole cluster is, _updateSeeThrough)
    if (!t) return;
    if (tool.id === TOOL.SELECT) {
      const creature = this._creatureOf(t.block);
      if (creature && !this.selected.includes(creature)) {
        this._hoverCreature = creature; // a creature you could select (a click swaps the selection to it: no path to it): outlined: _updateOutlines
      } else if (this.selected.length && this._targeting && this._isSelectTarget(t)) {
        toCm(...t.place, this.targetHL.position); // (lattice units -> cm)
        this.targetHL.material.color.set(BLOCK_COLORS[this.selected[0].type]); // (the creature's colour, like its Direction Guides)
        this.targetHL.visible = true;
        this._targetCell = { x: t.place[0], y: t.place[1], z: t.place[2] };
        // its shrinking pulses move with it (same frame), staying centred in it
        for (const p of this._pulses) if (p.obj.visible && p.followsTarget) p.obj.position.copy(this.targetHL.position);
      }
    } else if (tool.block) {
      if (t.place && t.placeFree) {
        toCm(...t.place, this.placeHL.position);
        // a darker shade of the block that would be placed
        this.placeHL.userData.material.color.set(BLOCK_COLORS[tool.block]).multiplyScalar(EDGE_SHADE);
        this.placeHL.visible = true;
      }
    } else if (t.block && !this._deleteHold?.armed) {
      toCm(t.block.x, t.block.y, t.block.z, this.deleteHL.position);
      this.deleteHL.visible = true;
    }
  }

  /**
   * Browser only: keeps the camera out of blocks (cameraCollision.js). The camera sweeps from
   * where it safely was last frame to where the controls put it, sliding along block surfaces
   * it would come too close to; blocks that arrive at it ease it out. When a surface stopped
   * some of the motion, the controls' leftover momentum is dropped, so they don't keep
   * pushing into it.
   */
  /**
   * Blocks the camera is inside, or so close to that the near plane cuts them (the creature
   * view's camera may pass through its own creature), are drawn see-through: dithered, inside
   * faces showing (World.setSeeThrough). A creature goes see-through whole; in Smooth
   * rendering, so does the cluster body. Not in XR.
   */
  _updateSeeThrough(now) {
    const blocks = new Set();
    // Accessibility → View Internal: the selected and controlled creatures, 3/4 opaque, their
    // inventories drawn inside them (in XR too)
    const shown = this.state.viewInternal && this.state.screen === 'playing'
      ? [...new Set([...this.selected, ...(this._controlled ?? [])])].filter((c) => this.world.get(c.x, c.y, c.z) === c)
      : [];
    // (see-through only while there's something inside to see)
    const internal = new Set(shown.filter((c) => this.world.clusterOf(c).some((b) => b.inventory)).flatMap((c) => this._bodyOf(c)));
    this.inventoryView.update(shown, now);
    if (!this._immersive) {
      this.cameraCollider ??= new CameraCollider(this.world);
      const p = this.worldRoot.worldToLocal(this.camera.position.clone());
      for (const block of this.cameraCollider.blocksNear(p, now, SEE_THROUGH_REACH_CM)) {
        if (isTranslucent(block.type)) continue;
        const creature = this._creatureOf(block);
        for (const b of creature ? this._bodyOf(creature) : [block]) blocks.add(b);
      }
    }
    // Delete held: the cluster it will take, dithered whole
    if (this._deleteHold?.armed) for (const b of this._deleteHold.blocks) if (this.world.get(b.x, b.y, b.z) === b && !isTranslucent(b.type)) blocks.add(b);
    this.world.setSeeThrough(blocks, internal);
  }

  // ---------------------------------------------------------------- Delete held: a whole cluster
  /**
   * The Delete tool pressed (mouse button, XR trigger, gamepad A: `source`) on a block: it acts
   * on letting go (_endDeleteHold): one block, or, held DELETE_HOLD_MS, its whole cluster
   * (World.clusterOf), shown meanwhile with a red wireframe over its outer surface and dithered
   * whole. Returns whether a hold began (else the caller uses the tool at once).
   */
  _startDeleteHold(source) {
    if (!this.toolsReady() || this._activeTool().id !== TOOL.DELETE || !this.target?.block) return false;
    this._cancelDeleteHold();
    this._deleteHold = { source, t0: performance.now(), block: this.target.block, armed: false, blocks: null };
    return true;
  }

  /** Per frame: a Delete held long enough takes in the whole cluster of the block it was pressed on. */
  _updateDeleteHold() {
    const h = this._deleteHold;
    if (!h) return;
    if (this._activeTool().id !== TOOL.DELETE || this.state.screen !== 'playing' || this.state.paused) return this._cancelDeleteHold();
    if (h.armed || performance.now() - h.t0 < DELETE_HOLD_MS) return;
    const block = this.world.get(h.block.x, h.block.y, h.block.z) === h.block ? h.block : this.target?.block;
    if (!block) return this._cancelDeleteHold();
    h.armed = true;
    h.blocks = this.world.clusterOf(block).filter((b) => !b.vanishing);
    this._showClusterWire(h.blocks);
    this.deleteHL.visible = false;
    playTick();
    this._pulse(0.5, 40);
  }

  /** Letting go of a Delete hold from `source`: the cluster goes if it was held long enough (returns true); else false (one block: the caller uses the tool). */
  _endDeleteHold(source) {
    const h = this._deleteHold;
    if (!h || h.source !== source) return false;
    this._cancelDeleteHold();
    if (!h.armed) return false;
    const live = h.blocks.filter((b) => this.world.get(b.x, b.y, b.z) === b);
    if (!live.length) return true;
    const where = this._soundAt(live[0]);
    let n = 0;
    for (const b of live) if (this.world.remove(b.x, b.y, b.z)) n++;
    if (n) {
      playDelete(where);
      this._syncCount();
      this._pulse(0.6, 60);
    }
    return true;
  }

  _cancelDeleteHold() {
    this._deleteHold = null;
    this._showClusterWire(null);
  }

  /**
   * The red wireframe over a cluster's outer surface (`blocks`; null: none): the edges of every
   * face of its blocks that faces out of it (a neighbour across it that isn't in the cluster),
   * leaving out edges between two such faces lying flat in one plane. Thick lines (instanced
   * thin cylinders, like the one-block Delete wireframe).
   */
  _showClusterWire(blocks) {
    if (this.clusterHL) {
      this.clusterHL.removeFromParent();
      this.clusterHL.dispose();
      this.clusterHL = null;
    }
    if (!blocks?.length) return;
    const inCluster = new Set(blocks.map((b) => cellKey(b.x, b.y, b.z)));
    const edges = new Map(); // edge key -> { a, b, normals }
    const c = new THREE.Vector3();
    const vkey = (v) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    for (const b of blocks) {
      toCm(b.x, b.y, b.z, c);
      for (const f of cellFaces()) {
        if (inCluster.has(cellKey(b.x + f.offset[0], b.y + f.offset[1], b.z + f.offset[2]))) continue; // (inside the cluster)
        for (let i = 0; i < f.verts.length; i++) {
          const a = f.verts[i].clone().add(c), e = f.verts[(i + 1) % f.verts.length].clone().add(c);
          const ka = vkey(a), ke = vkey(e);
          const k = ka < ke ? ka + '|' + ke : ke + '|' + ka;
          const edge = edges.get(k);
          if (edge) edge.normals.push(f.normal);
          else edges.set(k, { a, b: e, normals: [f.normal] });
        }
      }
    }
    const lines = [...edges.values()].filter((e) => e.normals.length !== 2 || e.normals[0].dot(e.normals[1]) < 0.999);
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 6, 1, true), this.deleteHL.userData.material, lines.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), mid = new THREE.Vector3();
    lines.forEach((e, i) => {
      const d = e.b.clone().sub(e.a);
      s.set(1, d.length(), 1);
      q.setFromUnitVectors(up, d.normalize());
      mid.copy(e.a).add(e.b).multiplyScalar(0.5);
      mesh.setMatrixAt(i, m.compose(mid, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.raycast = () => { };
    mesh.renderOrder = 3; // (after the see-through passes)
    this.deleteHL.parent.add(mesh);
    this.clusterHL = mesh;
  }

  /**
   * Windowed: eases the camera, subtly, so down (toward the world's origin) is down on screen.
   * `pos` (the camera's position, moved in place) drifts round its orbit about `target` to look
   * down on it from SETTLE_ELEVATION_DEG above its ground, and the camera's roll eases level.
   * Both fade out where there's no clear down (orbiting the origin itself, looking straight at
   * it), and are slow enough that the player's own orbiting always wins.
   */
  _settleCamera(dt, pos, target) {
    const ease = (angle, s, maxDegS) => Math.sign(angle) * Math.min(Math.abs(angle) * (1 - Math.exp(-dt / s)), THREE.MathUtils.degToRad(maxDegS) * dt);
    const origin = this.worldRoot.getWorldPosition(_setOrigin);
    // the height: over the target's ground (none when it's the origin itself)
    const ground = _setGround.copy(target).sub(origin);
    const off = _setOff.copy(pos).sub(target);
    const r = ground.length(), d = off.length();
    if (r > 1e-6 && d > 1e-6) {
      const weight = Math.min(1, (2 * r) / (r + d)); // far out round the origin: hardly any
      ground.divideScalar(r);
      const elevation = Math.asin(THREE.MathUtils.clamp(off.dot(ground) / d, -1, 1));
      const [lo, hi] = SETTLE_ELEVATION_DEG.map(THREE.MathUtils.degToRad);
      const goal = THREE.MathUtils.clamp(elevation, lo, hi);
      const axis = _setAxis.crossVectors(off, ground); // turning about it raises the camera
      if (goal !== elevation && axis.lengthSq() > 1e-12) {
        off.applyAxisAngle(axis.normalize(), ease(goal - elevation, SETTLE_S, SETTLE_MAX_DEG_S) * weight);
        pos.copy(target).add(off);
      }
    }
    // the roll: the camera's up turns, about the view line, toward the way up from the origin
    const fwd = _setFwd.copy(target).sub(pos).normalize();
    const want = _setWant.copy(pos).sub(origin).normalize();
    want.addScaledVector(fwd, -want.dot(fwd));
    const weight = want.length(); // looking straight at (or away from) the origin: no down to keep
    if (weight < 1e-3) return;
    const cur = _setCur.copy(this.camera.up).addScaledVector(fwd, -this.camera.up.dot(fwd));
    if (cur.lengthSq() < 1e-12) return;
    const angle = Math.atan2(_setAxis.crossVectors(cur, want).dot(fwd), cur.dot(want));
    this.camera.up.applyAxisAngle(fwd, ease(angle, ROLL_LEVEL_S, ROLL_LEVEL_MAX_DEG_S) * weight);
  }

  _collideCamera(now, dt) {
    this.cameraCollider ??= new CameraCollider(this.world);
    const cam = this.camera, root = this.worldRoot;
    const to = root.worldToLocal(cam.position.clone()); // cm, lattice space
    const away = to.clone().sub(root.worldToLocal(this.controls.target.clone())); // back off along the view line
    const { pos, blocked } = this.cameraCollider.resolve(this._camSafe, to, now, dt, away);
    this._camSafe = pos.clone();
    if (pos.distanceToSquared(to) > 1e-10) {
      cam.position.copy(root.localToWorld(pos));
      cam.lookAt(this.controls.target);
    }
    if (blocked) this._stopControlsMomentum();
  }

  /** Drops the trackball's leftover turning, zooming and panning (its ease-out after a drag). */
  _stopControlsMomentum() {
    const c = this.controls;
    c._lastAngle = 0;
    c._movePrev?.copy(c._moveCurr);
    c._zoomStart?.copy(c._zoomEnd);
    c._panStart?.copy(c._panEnd);
  }

  /**
   * Browser: once the camera is zoomed all the way in on its orbit target (minDistance),
   * further zooming in moves the camera and the target forward together, along the view
   * direction. So you can always fly on in the direction you face, e.g. out of a hollow
   * chamber through its entrance, instead of being stuck zooming at a target inside it.
   * `sph`: the gamepad's spherical offset, when called from _padCamera (then it applies there).
   */
  _flyForward(metres, radius = null) {
    const c = this.controls, cam = this.camera;
    const dist = radius ?? cam.position.distanceTo(c.target);
    if (dist > c.minDistance * 1.05 || metres <= 0 || this._pov) return; // (the creature's view stays on its head)
    const fwd = c.target.clone().sub(cam.position).normalize().multiplyScalar(metres);
    c.target.add(fwd);
    cam.position.add(fwd);
  }

  _updateOrbitLight(timeMs) {
    const a = (timeMs / 1000) * ((2 * Math.PI) / ORBIT_PERIOD_S);
    // x = R cos a, z = R sin a turns clockwise when viewed from above (looking down -Y)
    this.orbitLight.position.set(ORBIT_RADIUS_CM * Math.cos(a), ORBIT_HEIGHT_CM, ORBIT_RADIUS_CM * Math.sin(a));
  }

  // ---------------------------------------------------------------- browser gamepad
  _pickPad = createPadPicker();

  _pollBrowserGamepad(dt) {
    this._steerStick = null; // set again below while the left stick steers a creature
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
    // Touch controllers (e.g. Quest Browser / Link in window mode) are not standard
    // gamepads: only the right stick is used, to switch tools, same as in XR.
    const isTouch = (p) => p.mapping === 'xr-standard' || !!p.hand || /oculus|touch|meta/i.test(p.id);
    const rightTouch = pads.find((p) => isTouch(p) && (p.hand === 'right' || /right/i.test(p.id)));
    if (rightTouch) this._touchStickTools(rightTouch);
    const others = chosenPads().filter((p) => !isTouch(p)); // (Controls → Gamepad: all of them, or the one chosen)
    const read = this._pickPad(others); // (the one last used, of several)
    if (!read) return;
    const { pad: gp, pressed, prev } = read;
    if (this.state.cameraPanel) return; // (the Camera Tracking panel reads the pad itself)
    const edge = (i) => pressed[i] && !prev[i];
    if (prev[0] && !pressed[0] && this._deleteHold?.source === 'pad') {
      this._updateTarget();
      if (!this._endDeleteHold('pad')) this.useTool(); // (Delete: on letting go of A, the cluster if held)
    }
    const ax = (i) => {
      const v = gp.axes[i] || 0;
      return Math.abs(v) < 0.18 ? 0 : v;
    };
    // LT / RT zoom out / in, by how far they're pulled
    const trigger = (i) => {
      const v = gp.buttons[i]?.value ?? (gp.buttons[i]?.pressed ? 1 : 0);
      return v < 0.05 ? 0 : v;
    };
    const zoom = trigger(6) - trigger(7);
    const aiming = this._padAim(pressed, prev, ax); // holding Y / B: the left stick aims Eat / Excrete (acts on letting go)
    if (!pressed.some(Boolean) && ![0, 1, 2, 3].some((i) => ax(i)) && !zoom) {
      this._padStickArmed = this._padStickArmedX = true;
      return;
    }
    unlockAudio();
    const s = this.state;
    if (this.isMenuOpen(s)) return this._padMenu(edge, ax);
    if (s.screen !== 'playing') return;
    if (s.editing) return this._padEdit(edge, ax);
    if (!s.gamepadAim) this.setState({ gamepadAim: true });
    if (edge(9)) return this.toggleMenu(); // Start
    if (edge(11)) this.toggleControlSchema(); // R3: Observer ↔ Creature controls (and its view)
    const steering = this._steerTargets().length > 0; // the left stick moves the controlled (else selected) creature
    if (steering && !aiming && pressed[10]) this._steerAway(); // L3 held: straight away from the camera
    else if (steering && !aiming) this._steerControlled(ax(0), ax(1));
    if (edge(0) && !(this._aim?.source === 'pad' && this._aim.kind === 'mate')) {
      // A: use the tool (at the crosshair; Observer controls only), unless it's started a Mate
      this._updateTarget();
      if (!this._startDeleteHold('pad')) this.useTool();
    }
    // Y: a selected creature eats (what's in front of it), B: excretes (what's in its tail's slot):
    // on letting go, the way the left stick chose meanwhile (_padAim)
    if (edge(2) && !this.cancelSelection()) return this.openEdit(); // X: deselect (cancels the Select tool's orders); nothing selected: the Edit panel
    if (edge(8)) this.selectedToggleWait(); // View (Back): selected creatures wait, or resume what they were doing
    if (edge(4)) this.cycleTool(-1); // LB
    if (edge(5)) this.cycleTool(1); // RB
    // the triggers zoom (LT out, RT in; the left stick doesn't); in the creature's view the
    // camera orbits its head the same way (no panning: see _padCamera)
    this._padCamera(dt, ax(2), ax(3), THREE.MathUtils.clamp(zoom, -1, 1), [pressed[12], pressed[13], pressed[14], pressed[15]]);
  }

  /** D-pad / left stick moves the focus (by the grid, among a dropdown's choices), A selects, B goes back, Start closes the pause menu. */
  _padMenu(edge, ax) {
    const s = this.state;
    const model = menuModel(s), items = pageFocusables(model), cells = focusCells(model, items);
    if (!items.length) return;
    let idx = items.findIndex((it) => it.id === s.menuFocus);
    const ly = ax(1);
    let stick = 0;
    if (this._padStickArmed !== false && Math.abs(ly) > 0.6) {
      stick = Math.sign(ly);
      this._padStickArmed = false;
    } else if (Math.abs(ly) < 0.3) this._padStickArmed = true;
    const lx = ax(0);
    let stickX = 0;
    if (this._padStickArmedX !== false && Math.abs(lx) > 0.6 && Math.abs(lx) > Math.abs(ly)) {
      stickX = Math.sign(lx);
      this._padStickArmedX = false;
    } else if (Math.abs(lx) < 0.3) this._padStickArmedX = true;
    const down = edge(13) || stick > 0, up = edge(12) || stick < 0;
    if (up || down || ((edge(0)) && idx < 0)) {
      idx = idx < 0 ? 0 : stepCell(cells, idx, down ? 'down' : 'up');
      this.setState({ menuFocus: items[idx].id });
      playTick();
      return;
    }
    // left / right: across a dropdown's choices
    const across = edge(15) ? 1 : edge(14) ? -1 : stickX;
    if (across && cells[idx]?.choice) {
      const next = stepCell(cells, idx, across < 0 ? 'left' : 'right');
      if (next === idx) return;
      this.setState({ menuFocus: items[next].id });
      playTick();
      return;
    }
    // D-pad left / right adjusts a focused slider (Options → Speed)
    const slider = items[idx]?.slider;
    if (slider && (edge(14) || edge(15))) {
      this._setSlider(items[idx].id, slider.value + (edge(15) ? 1 : -1) * slider.step); // one notch
      playTick();
      return;
    }
    if (slider && edge(0)) return; // A on a slider: nothing to press
    if (edge(0)) return this._keyMenuGo(items[idx].id); // A
    if (edge(1)) {
      // B: closes an open dropdown, else the open section the focus is in, else goes back
      if (s.dropdown) this._closeDropdown();
      else if (sectionOf(menuModel(s), s.menuFocus)) this._closeSection();
      else if (s.menu !== 'main') this.menuAction('back');
      else if (s.paused) this.resume();
      return;
    }
    if (edge(9) && s.paused) this.resume();
  }

  /** Options → Controls → Gamepad: `gamepad`, AUTO or one's key (gamepads.js); remembered. */
  setGamepad(gamepad = AUTO) {
    choosePad(gamepad);
    this.setState({ gamepad });
  }

  /**
   * Options → Controls → Gyro Controller: the browser's device picker (gyro.js). It needs a
   * click or a key (the press that called this), not a gamepad's button: browsers don't count those.
   */
  findGyro() {
    const status = (st) => this.setState({ gyro: { ...this.state.gyro, name: gyroName(), status: st } });
    status(null);
    requestGyro().then(
      (found) => status(found === '' ? 'No Gyro in It' : null),
      () => status('Not Found'),
    );
  }

  /**
   * Options → Controls → Gyro Turning (windowed, playing, Options closed): the pad turned turns the
   * camera as far (× Gyro Sensitivity), as aiming would: turned right, it looks right; tilted up,
   * up (whatever the stick's Normal / Invert). It orbits as the right stick does (_padCamera). The
   * gyro's turns are always taken, so they don't pile up while it's off or Options is open.
   */
  _gyroCamera() {
    const g = takeGyro();
    const s = this.state;
    if (!s.gyroTurning || !s.gyro.name || s.screen !== 'playing' || s.paused || (!g.yaw && !g.pitch)) return;
    const k = s.gyroSensitivity * THREE.MathUtils.DEG2RAD;
    this._turnCamera(g.yaw * k, g.pitch * k);
  }

  /** The camera orbited so it looks further left (`yaw` +) and up (`pitch` +), radians: the gyro's. */
  _turnCamera(yaw, pitch) {
    const c = this.controls, cam = this.camera;
    const pov = this._pov?.desired ? this._pov : null;
    if (pov) cam.position.copy(pov.desired);
    const off = cam.position.clone().sub(c.target);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const upv = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    // (yaw +: turned left; orbiting round the up axis the + way swings the view left. Pitch +: up; over the right axis, + looks up)
    const turn = new THREE.Quaternion().setFromAxisAngle(upv, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(right, pitch));
    off.applyQuaternion(turn);
    cam.up.copy(upv).applyQuaternion(turn);
    cam.position.copy(c.target).add(off);
    cam.lookAt(c.target);
    if (pov) pov.desired.copy(cam.position);
  }

  /**
   * Right stick orbits (like the trackball: about the camera's own up and right axes, so it
   * keeps turning over the poles), the triggers zoom (`ly`: < 0 in), D-pad pans.
   */
  _padCamera(dt, rx, ry, ly, [du, dd, dl, dr]) {
    if (!rx && !ry && !ly && !du && !dd && !dl && !dr) return;
    const c = this.controls, cam = this.camera;
    const pov = this._pov?.desired ? this._pov : null; // the creature's view: orbit where it wants the camera, not where walls pulled it in
    if (pov) cam.position.copy(pov.desired);
    const off = cam.position.clone().sub(c.target);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const upv = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const sign = this._cameraSign() * this.state.cameraSpeed; // (inverted or not, at Camera Speed)
    rx *= sign;
    ry *= sign;
    // stick right: round the camera's up axis; stick down: over its right axis (the other way when inverted)
    const turn = new THREE.Quaternion().setFromAxisAngle(upv, rx * 2.2 * dt)
      .multiply(new THREE.Quaternion().setFromAxisAngle(right, ry * 1.6 * dt));
    off.applyQuaternion(turn);
    cam.up.copy(upv).applyQuaternion(turn);
    const radius = THREE.MathUtils.clamp(off.length() * Math.exp(ly * 1.6 * dt), c.minDistance, c.maxDistance);
    if (ly < 0) this._flyForward(-ly * FLY_M_PER_PAD_S * dt, radius); // RT past the zoom limit: fly forward
    off.setLength(radius);
    const pan = new THREE.Vector3();
    if ((du || dd || dl || dr) && !this._pov) {
      const speed = radius * 0.8 * dt;
      pan.addScaledVector(right, ((dr ? 1 : 0) - (dl ? 1 : 0)) * speed);
      pan.addScaledVector(upv, ((du ? 1 : 0) - (dd ? 1 : 0)) * speed);
    }
    c.target.add(pan);
    cam.position.copy(c.target).add(off);
    cam.lookAt(c.target);
    if (pov) pov.desired.copy(cam.position);
  }

  turnMs = null; // the Performance panel: how long the last turn's actions (_turn) took, ms
  _animTotal = 0; // …and World.updateAnimations' time, ms, over _animFrames frames, since its last figures (performanceModel)
  _animFrames = 0;

  /** Paused, the picture is drawn only for a while after something may have changed it (_tick): this is that something. */
  wake(frames = WAKE_FRAMES) {
    this._wakeFrames = Math.max(this._wakeFrames ?? 0, frames);
  }

  /**
   * Whether this frame can be skipped: paused (windowed: XR always draws), with nothing changed
   * for WAKE_FRAMES frames (a setting, the camera, the canvas's size, a gamepad being used). The
   * scene stands still while paused, so the last frame drawn is still right; the GPU rests.
   */
  _canIdle() {
    const s = this.state;
    if (s.tracksHead || s.cameraPanel) return false; // (the picture leans with the head, paused too)
    if (!s.paused || this._immersive || s.performanceOpen) return false; // (Performance open: its figures go on, paused too)
    if (this._padActive()) this.wake(); // (the gamepad works the menu: _pollBrowserGamepad)
    if (this._wakeFrames > 0) {
      this._wakeFrames--;
      return false;
    }
    return true;
  }

  /** Whether a (non-XR) gamepad has a button down or a stick pushed. */
  _padActive() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p?.connected) continue;
      if (p.buttons.some((b) => b.pressed || b.value > 0.2) || p.axes.some((a) => Math.abs(a) > 0.2)) return true;
    }
    return false;
  }

  _tick = (time) => {
    perfFrameStart(time);
    try {
      this._frame(time);
    } finally {
      perfFrameEnd();
    }
  };

  _frame(time) {
    const now = time ?? performance.now();
    this._idle = this._canIdle();
    if (this._idle) {
      this._lastTime = now;
      return;
    }
    const dt = Math.min(0.1, Math.max(0, (now - (this._lastTime ?? now)) / 1000));
    this._lastTime = now;
    // the scene clock only runs while the game does: pausing freezes the shaders' animation,
    // the revolving light, sliding blocks, eyes, wings and legs (World.time)
    const s0 = this.state;
    if (s0.screen === 'playing' && !s0.paused) this.world.advanceTime(dt * 1000);
    const sceneNow = this.world.time;
    this._updateOrbitLight(sceneNow);
    this._advanceClock(dt);
    const a0 = performance.now();
    this.world.updateAnimations(sceneNow); // every 3D object's per-frame update (see World.updateAnimations)
    this.painPulses.update(this.world, sceneNow, this.camera);
    this.healthBars.update(this.world, sceneNow, this.camera);
    const animated = performance.now() - a0;
    this._animTotal += animated;
    this._animFrames++;
    this._updateSelectionVisuals(sceneNow);
    this._soundArrivals();
    this._updateStepMarkers();
    this._updateAimGuides();
    this._straighten(); // (the head's lean and turn are for the picture only: the controls go on from where they had the camera)
    if (this.state.handheld) this.cardboard.update(); // the camera follows the phone
    const xr = this._immersive;
    if (!xr) {
      this._pollBrowserGamepad(dt);
      this._gyroCamera();
      this._pollKeys(); // WASD / arrows: steer (or aim E / Q)
      this.controls.rotateSpeed = ROTATE_SPEED * this.state.cameraSpeed * this._cameraSign(); // mouse orbiting, at Camera Speed, inverted or not
      if (this._pov) this._updateCreatureView(sceneNow, dt);
      else {
        this._stepZoomOut(dt);
        this.controls.update();
        this._settleCamera(dt, this.camera.position, this.controls.target);
        this.camera.lookAt(this.controls.target);
        this._collideCamera(now, dt);
        this._applyLookBlend(dt); // (just after leaving a creature's view: still turning to the origin)
      }
      this._headCamera(sceneNow, dt);
    }
    this._updateSeeThrough(sceneNow);
    this._updateActions();
    if (xr) {
      this._xrFrames++;
      if (this._needsXRPlacement && this._xrFrames > 2) {
        this._needsXRPlacement = false;
        this._placeWorldInFront();
      }
      this._pollGamepads();
      this._updateGrab();
      this._stepXrZoom(dt);
      this._updateHeld();
      this.controllerGuide.update(this.state.controllerGuide && !this._gazeMode() ? this.hands : null, (hand) => this._guideTexts(hand), this.camera);
      this._updateGazeDock(dt);
      const flat = this.screenUI(); // the page's UI is in front instead (XR: Phone AR)
      const dbg = this.state.debugMode && !flat;
      this.debugTablet.mesh.visible = dbg;
      this._updateResize();
      if (dbg) {
        const grabbed = this._panelGrabs.left?.key === 'debug' || this._panelGrabs.right?.key === 'debug';
        const open = !debugSections.getSnapshot().panel;
        this.debugTablet.draw(open ? debugModel(this) : null, this._hudHover === 'debug' ? 'toggle' : this._tabletHoverId, grabbed || this._tabletHover);
      }
      this.perfTablet.mesh.visible = !flat;
      if (!flat) {
        const grabbed = this._panelGrabs.left?.key === 'performance' || this._panelGrabs.right?.key === 'performance';
        this.perfTablet.draw(this.state.performanceOpen ? this.performanceModel() : null, this._hudHover === 'performance' ? 'toggle' : null, grabbed || this._perfHover);
      }
      let msg = null;
      if (this._hudMessage && performance.now() < this._hudMessage.until) msg = this._hudMessage.text;
      const playing = this.state.screen === 'playing';
      this.rightHud.draw({
        open: this.state.rightHudOpen,
        tools: this.toolsAvailable(),
        toolsOpen: this.state.toolsOpen,
        actions: this.state.actions,
        glyphs: Engine.ACTION_GLYPHS.xr,
        toolIndex: this.state.toolIndex,
        label: this.toolLabel(),
        message: msg,
        style: { materials: this.state.materials, smooth: this.state.smoothRendering },
        hover: this._hudHover === 'rightHud' ? 'toggle' : this._hudHover ?? this._toolHover,
      });
      this.rightHud.mesh.visible = playing && !flat;
      if (playing && !flat) this.headerPlaque.update(this.state, this._headPose(), dt);
      else this.headerPlaque.hide();
      this.menuPanel.mesh.visible = !flat; // (closed, just its gear)
      this.viewPanel.mesh.visible = !flat && this.state.views.includes('hmd'); // (XR: HMD Stereo: not on phones)
      this.viewPanel.draw(this._hudHover === 'view');
      this._updatePanelGrabs(dt);
      this._layoutPanels();
      for (const e of Object.values(this._panels)) if (e.panel.mesh.visible) e.panel.updateSlab(); // (each panel 1 cm thick)
    }
    this._dt = dt;
    this._updateTarget();
    this._updateDeleteHold();
    this._updateTargetLine(sceneNow);
    this._updateOutlines(sceneNow);
    this._updateListener();
    this._render(dt);
  }

  /** Where lattice cell `cell` ({x, y, z}) is in the scene (metres), for positional sound; null without one. */
  _soundAt(cell) {
    if (!cell) return null;
    this.worldRoot.updateWorldMatrix(true, false);
    return this.worldRoot.localToWorld(toCm(cell.x, cell.y, cell.z, new THREE.Vector3()));
  }

  /** Scene sounds are heard from the camera (the headset in XR). */
  _updateListener() {
    const cam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    cam.matrixWorld.decompose(_earPos, _earQuat, _earScale);
    setListener(_earPos, _earFwd.set(0, 0, -1).applyQuaternion(_earQuat), _earUp.set(0, 1, 0).applyQuaternion(_earQuat));
  }

  dispose() {
    watchPerf(false);
    setPerf({ renderer: null });
    this._freeLoop = null;
    this.renderer.setAnimationLoop(null);
    if (this.state.handheld) this._exitHandheld();
    setMusicLevel(0); // fades out
    this._ro?.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('wheel', this._onWheel);
    el.removeEventListener('pointermove', this._onPointerMove);
    el.removeEventListener('pointerleave', this._onPointerLeave);
    el.removeEventListener('pointerdown', this._onPointerDown);
    el.removeEventListener('pointerup', this._onPointerUp);
    el.removeEventListener('dblclick', this._onDoubleClick);
    el.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('dragover', this._onDragOver);
    window.removeEventListener('drop', this._onDrop);
    this._uiRoot?.removeEventListener('beforexrselect', this._onBeforeXRSelect);
    this.controls.dispose();
    this.renderer.dispose();
    el.remove();
    this.listeners.clear();
  }
}
